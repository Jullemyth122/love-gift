// AAA Procedural Pop-Up Papercraft Engine for Aphrodite (inspired by xikhar/papercraft, MIT).
// Implements the full physical cut-paper collage model in TypeScript + Three.js:
//   - Fibrous cotton/kraft cardstock sheet + Sobel tangent-space fiber normal map
//   - True pixel-mask `appliquePart` layered collage compositing: directional warm drop shadow,
//     2-step far-edge bevel shade, crisp sunlit upper-left pale cut-paper lip, optional core rim & mottle
//   - Dead-matte `LAMBERT_PAPER` BRDF (soft wrap terminator, world-colored shadow leak, back-lit translucency)
//   - ExtrudeGeometry cardstock constructors: makeCard, crossCard (+ folded glue tabs), fanCard, boxFold,
//     foldedGiftBox (real 3D folded paper presents with cut-paper ribbon bows), and damped FlapSpring hinges.
import * as THREE from "three";

export type Pt2 = [number, number];

// ---------------------------------------------------------------------------
// Seeded PRNG & Paper-Safe Color Helpers
// ---------------------------------------------------------------------------
export function prng(seed = 1): () => number {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

/** Paper-safe shading: darkens toward warm umber (never grey/black), lightens toward cream white. */
export function shadePaper(c: string, k: number): string {
  return k < 0 ? mixHex(c, "#2b1a0e", Math.min(1, -k)) : mixHex(c, "#fff7e8", Math.min(1, k));
}

export function rgbaHex(c: string, a: number): string {
  const [r, g, b] = hexToRgb(c);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------------------
// Shared Fibrous Cardstock Sheet, Normal Map & Per-Layer Felt/Paper Mottle
// ---------------------------------------------------------------------------
function tileNoise(size: number, cells: number, r: () => number): Float32Array {
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  const s = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * s;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells;
    const r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x++) {
      const fx = x * s;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells;
      const c1 = (x0 + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

export interface PaperStock {
  sheet: HTMLCanvasElement;
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let cachedStock: PaperStock | null = null;
let cachedMottle: HTMLCanvasElement | null = null;
const scratchCanvases: HTMLCanvasElement[] = [];

function getScratch(idx: number, W: number, H: number): HTMLCanvasElement {
  let c = scratchCanvases[idx];
  if (!c) {
    c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    scratchCanvases[idx] = c;
  } else if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = "source-over";
  x.globalAlpha = 1;
  x.shadowColor = "rgba(0,0,0,0)";
  x.shadowBlur = 0;
  x.shadowOffsetX = 0;
  x.shadowOffsetY = 0;
  x.clearRect(0, 0, W, H);
  return c;
}

function getPaperMottle(): HTMLCanvasElement {
  if (cachedMottle) return cachedMottle;
  const S = 256;
  const r = prng(91);
  const a = tileNoise(S, 9, r);
  const b = tileNoise(S, 24, r);
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  const img = g.createImageData(S, S);
  const d = img.data;
  for (let i = 0, p = 0; i < a.length; i++, p += 4) {
    const v = a[i] * 0.6 + b[i] * 0.4 - 0.5;
    const k = Math.min(1, Math.abs(v) * 2.4);
    d[p] = d[p + 1] = d[p + 2] = v > 0 ? 32 : 255;
    d[p + 3] = Math.round(k * 38);
  }
  g.putImageData(img, 0, 0);
  g.lineCap = "round";
  for (let i = 0; i < 420; i++) {
    const x = r() * S, y = r() * S, an = r() * Math.PI, l = 3 + r() * 10;
    g.strokeStyle = r() < 0.55 ? "rgba(255,250,238,0.20)" : "rgba(40,22,6,0.14)";
    g.lineWidth = 0.7 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l);
    g.stroke();
  }
  cachedMottle = c;
  return c;
}

/**
 * Pixel-mask cut-paper appliqué compositing (exact xikhar/papercraft `appliquePart` algorithm):
 * casts directional warm drop shadow, 2-step far-edge shade, optional pale cut-core rim, and
 * crisp sunlit upper-left cut-paper highlight lip from the layer's alpha mask!
 */
function compositeAppliqueLayer(
  g: CanvasRenderingContext2D,
  M: HTMLCanvasElement,
  W: number,
  H: number,
  opts: {
    depth: number;
    shadow: number;
    lip: number;
    shade: number;
    rim: number;
    mottle: number;
    alpha: number;
    light: [number, number];
    shadowColor: string;
    lipColor: string;
    shadeColor: string;
    rimColor: string;
  },
  r: () => number,
) {
  const ll = Math.hypot(opts.light[0], opts.light[1]) || 1;
  const lx = opts.light[0] / ll;
  const ly = -opts.light[1] / ll; // canvas Y-down
  const d = opts.depth;

  if (opts.mottle > 0) {
    const mg = M.getContext("2d")!;
    const pat = mg.createPattern(getPaperMottle(), "repeat");
    if (pat) {
      if (pat.setTransform) {
        pat.setTransform(new DOMMatrix().translateSelf(Math.floor(r() * 256), Math.floor(r() * 256)));
      }
      mg.save();
      mg.setTransform(1, 0, 0, 1, 0, 0);
      mg.globalCompositeOperation = "source-atop";
      mg.globalAlpha = Math.min(1, opts.mottle);
      mg.fillStyle = pat;
      mg.fillRect(0, 0, W, H);
      mg.restore();
    }
  }

  const makeEdgeBand = (dx: number, dy: number, color: string) => {
    const E = getScratch(1, W, H);
    const eg = E.getContext("2d")!;
    eg.drawImage(M, 0, 0);
    eg.globalCompositeOperation = "destination-out";
    eg.drawImage(M, dx, dy);
    eg.globalCompositeOperation = "source-in";
    eg.fillStyle = color;
    eg.fillRect(0, 0, W, H);
    return E;
  };

  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);

  if (opts.shadow > 0) {
    g.shadowColor = opts.shadowColor;
    g.shadowBlur = d * 1.55 * opts.shadow;
    g.shadowOffsetX = -lx * d * 1.15 * opts.shadow;
    g.shadowOffsetY = -ly * d * 1.15 * opts.shadow;
  }
  g.globalAlpha = opts.alpha;
  g.drawImage(M, 0, 0);
  g.shadowColor = "rgba(0,0,0,0)";
  g.shadowBlur = 0;
  g.shadowOffsetX = 0;
  g.shadowOffsetY = 0;

  if (opts.shade > 0) {
    const w = d * 1.75 * opts.shade;
    g.globalAlpha = opts.alpha * 0.16;
    g.drawImage(makeEdgeBand(lx * w, ly * w, opts.shadeColor), 0, 0);
    g.globalAlpha = opts.alpha * 0.22;
    g.drawImage(makeEdgeBand(lx * w * 0.45, ly * w * 0.45, opts.shadeColor), 0, 0);
  }

  if (opts.rim > 0) {
    const w = d * 1.1 * opts.rim;
    const R = getScratch(1, W, H);
    const rg = R.getContext("2d")!;
    rg.drawImage(M, 0, 0);
    rg.globalCompositeOperation = "destination-in";
    for (let k = 0; k < 4; k++) {
      rg.drawImage(M, Math.cos((k * Math.PI) / 2 + Math.PI / 4) * w, Math.sin((k * Math.PI) / 2 + Math.PI / 4) * w);
    }
    const E = getScratch(2, W, H);
    const eg = E.getContext("2d")!;
    eg.drawImage(M, 0, 0);
    eg.globalCompositeOperation = "destination-out";
    eg.drawImage(R, 0, 0);
    eg.globalCompositeOperation = "source-in";
    eg.fillStyle = opts.rimColor;
    eg.fillRect(0, 0, W, H);
    g.globalAlpha = opts.alpha * 0.80;
    g.drawImage(E, 0, 0);
  }

  if (opts.lip > 0) {
    const w = d * 0.92 * opts.lip;
    g.globalAlpha = opts.alpha * 0.54;
    g.drawImage(makeEdgeBand(-lx * w, -ly * w, opts.lipColor), 0, 0);
  }

  g.restore();
}

export function getPaperStock(): PaperStock {
  if (cachedStock) return cachedStock;
  const size = 512;
  const r = prng(77);
  const sheet = document.createElement("canvas");
  sheet.width = size;
  sheet.height = size;
  const g = sheet.getContext("2d", { willReadFrequently: true })!;
  const baseColor = "#f4ece0";
  g.fillStyle = baseColor;
  g.fillRect(0, 0, size, size);

  const lo = tileNoise(size, 6, r);
  const mid = tileNoise(size, 24, r);
  const tooth = tileNoise(size, 102, r);
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0, p = 0; i < lo.length; i++, p += 4) {
    const m = 1 + 0.068 * ((lo[i] - 0.5) * 1.4 + (mid[i] - 0.5) * 0.6) + 0.065 * (tooth[i] - 0.5) * 2 + 0.036 * (r() - 0.5) * 2;
    d[p] = Math.min(255, d[p] * m);
    d[p + 1] = Math.min(255, d[p + 1] * m);
    d[p + 2] = Math.min(255, d[p + 2] * m * 0.995);
  }
  g.putImageData(img, 0, 0);

  const nFibres = Math.round((size * size) / 270);
  const lightF = rgbaHex(mixHex(baseColor, "#ffffff", 0.72), 0.25);
  const darkF = rgbaHex(shadePaper(baseColor, -0.45), 0.15);
  g.lineCap = "round";
  for (let i = 0; i < nFibres; i++) {
    const x = r() * size;
    const y = r() * size;
    const a = r() < 0.35 ? 0.16 * (r() - 0.5) : r() * Math.PI;
    const len = 3.5 + r() * r() * 28;
    const bend = (r() - 0.5) * len * 0.5;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    g.strokeStyle = r() < 0.72 ? lightF : darkF;
    g.lineWidth = 0.65 + r() * 0.95;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + len < 0 || x + ox - len > size || y + oy + len < 0 || y + oy - len > size) continue;
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + dx * 0.5 - (dy / len) * bend, y + oy + dy * 0.5 + (dx / len) * bend, x + ox + dx, y + oy + dy);
        g.stroke();
      }
    }
  }

  for (let i = 0; i < 44; i++) {
    g.fillStyle = r() < 0.65 ? rgbaHex(shadePaper(baseColor, -0.58), 0.30) : "rgba(255,255,255,0.36)";
    g.beginPath();
    g.ellipse(r() * size, r() * size, 0.5 + r() * 0.9, 0.35 + r() * 0.6, r() * 3, 0, Math.PI * 2);
    g.fill();
  }

  // Tangent-space Sobel normal map directly from the paper sheet luminance
  const src = g.getImageData(0, 0, size, size).data;
  const L = new Float32Array(size * size);
  for (let i = 0, p = 0; i < L.length; i++, p += 4) {
    L[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  }
  const nrmCanvas = document.createElement("canvas");
  nrmCanvas.width = size;
  nrmCanvas.height = size;
  const ng = nrmCanvas.getContext("2d")!;
  const nImg = ng.createImageData(size, size);
  const nd = nImg.data;
  const at = (x: number, y: number) => L[((y + size) % size) * size + ((x + size) % size)];
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1;
      const invL = 1 / Math.hypot(nx, ny, nz);
      nx *= invL;
      ny *= invL;
      nz *= invL;
      const p = (y * size + x) * 4;
      nd[p] = (nx * 0.5 + 0.5) * 255;
      nd[p + 1] = (ny * 0.5 + 0.5) * 255;
      nd[p + 2] = (nz * 0.5 + 0.5) * 255;
      nd[p + 3] = 255;
    }
  }
  ng.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.userData.shared = true;

  const normalMap = new THREE.CanvasTexture(nrmCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;
  normalMap.userData.shared = true;

  cachedStock = { sheet, map, normalMap };
  return cachedStock;
}

// ---------------------------------------------------------------------------
// Dead-Matte Paper BRDF Material (world-colored shadow leak + soft wrap)
// ---------------------------------------------------------------------------
export const PAPER_LIGHT = {
  wrap: { value: 0.30 },
  leak: { value: new THREE.Color("#7a8eb8") },
  trans: { value: 0.28 },
  transTint: { value: new THREE.Color("#ffd098") },
};

const LAMBERT_PAPER_PARS = /* glsl */ `
varying vec3 vViewPosition;
uniform float uPaperWrap;
uniform vec3 uPaperLeak;
uniform float uPaperTrans;
uniform vec3 uPaperTransTint;
float gPaperShadow = 1.0;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert(
  const in IncidentLight directLight,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in LambertMaterial material,
  inout ReflectedLight reflectedLight
) {
  float nl = dot(geometryNormal, directLight.direction);
  float front = saturate((nl + uPaperWrap) / (1.0 + uPaperWrap));
  vec3 irradiance = front * directLight.color * mix(uPaperLeak, vec3(1.0), gPaperShadow);
  float back = saturate((-nl + 0.1) / 1.1);
  irradiance += back * uPaperTrans * uPaperTransTint * directLight.color * gPaperShadow;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
  gPaperShadow = 1.0;
}
void RE_IndirectDiffuse_Lambert(
  const in vec3 irradiance,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in LambertMaterial material,
  inout ReflectedLight reflectedLight
) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;

let patchedLightsBegin: string | null = null;
function getPaperLightsChunk(): string {
  if (patchedLightsBegin !== null) return patchedLightsBegin;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const marker = "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]";
  const at = src.indexOf(marker);
  if (at < 0) {
    patchedLightsBegin = src;
    return src;
  }
  const end = src.indexOf(";", at) + 1;
  const call = src.slice(at + "directLight.color *= ".length, end);
  patchedLightsBegin = `${src.slice(0, at)}gPaperShadow = ${call}\n${src.slice(end)}`;
  return patchedLightsBegin;
}

export function createPaperMaterial(opts: {
  color?: string;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  emissive?: string | null;
  emissiveMap?: THREE.Texture | null;
  emissiveIntensity?: number;
  side?: THREE.Side;
  alphaTest?: number;
  transparent?: boolean;
  opacity?: number;
} = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({
    color: opts.color ?? "#ffffff",
    map: opts.map ?? null,
    normalMap: opts.normalMap ?? null,
    side: opts.side ?? THREE.FrontSide,
    ...(opts.alphaTest ? { alphaTest: opts.alphaTest } : {}),
    ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 1 } : {}),
  });
  if (opts.normalMap) {
    const ns = opts.normalScale ?? 0.62;
    m.normalScale.set(ns, ns);
  }
  if (opts.emissive) {
    m.emissive.set(opts.emissive);
    m.emissiveIntensity = opts.emissiveIntensity ?? 1.65;
  }
  if (opts.emissiveMap) {
    m.emissiveMap = opts.emissiveMap;
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperWrap = PAPER_LIGHT.wrap;
    shader.uniforms.uPaperLeak = PAPER_LIGHT.leak;
    shader.uniforms.uPaperTrans = PAPER_LIGHT.trans;
    shader.uniforms.uPaperTransTint = PAPER_LIGHT.transTint;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_lambert_pars_fragment>", LAMBERT_PAPER_PARS)
      .replace("#include <lights_fragment_begin>", getPaperLightsChunk());
  };
  m.customProgramCacheKey = () => (opts.alphaTest ? "aphrodite-papercraft-cutout" : "aphrodite-papercraft-lambert");
  return m;
}

export function clonePaperMaterial(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}

export function edgeColorFor(printColor: string, core = "#f4e6c8"): string {
  const [r, g, b] = hexToRgb(printColor);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.42 ? mixHex(shadePaper(printColor, -0.45), core, 0.08) : mixHex(shadePaper(printColor, -0.38), core, 0.14);
}

// ---------------------------------------------------------------------------
// Cut-Paper Silhouette Generators (y = 0 is the fold line!)
// ---------------------------------------------------------------------------
export const paperShape = {
  rect(w: number, h: number): Pt2[] {
    return [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
  },
  mound(r: () => number, w = 2.0, h = 0.85, lobes = 7, depth = 0.16, n = 54): Pt2[] {
    const ph = r() * Math.PI;
    const k = Math.max(1, lobes) / 2;
    const out: Pt2[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      const rr = 1 - depth * (1 - Math.pow(Math.abs(Math.sin(a * k * 2 + ph)), 0.62));
      out.push([Math.cos(a) * (w / 2) * rr, Math.max(0, Math.sin(a)) * h * rr]);
    }
    out[0][1] = 0;
    out[n][1] = 0;
    return out;
  },
  grassTuft(r: () => number, w = 0.85, h = 0.44, blades = 5): Pt2[] {
    // Chunky, scissor-cut scalloped grass fan (no razor spikes — every tip is a rounded botanical leaf blade!)
    const out: Pt2[] = [[w * 0.42, 0]];
    for (let i = 0; i < blades; i++) {
      const u = i / (blades - 1); // 0 right -> 1 left
      const bx = (0.42 - u * 0.84) * w;
      const lean = (0.5 - u) * 0.28 * w;
      const bh = h * (0.68 + 0.34 * Math.sin(u * Math.PI) + (r() - 0.5) * 0.12);
      const bw = (w / blades) * 0.42;
      out.push([bx + bw * 0.7 + lean * 0.4, bh * 0.58]);
      out.push([bx + lean, bh]);
      out.push([bx - bw * 0.7 + lean * 0.4, bh * 0.54]);
      if (i < blades - 1) out.push([bx - bw * 1.05, bh * 0.24]);
    }
    out.push([-w * 0.42, 0]);
    return out;
  },
  pine(w = 1.15, h = 2.35, tiers = 5, trunkW = 0.24, trunkH = 0.32): Pt2[] {
    const right: Pt2[] = [[trunkW * 0.56, 0], [trunkW * 0.48, trunkH]];
    const span = h - trunkH;
    for (let i = 0; i < tiers; i++) {
      const u0 = i / tiers;
      const u1 = (i + 1) / tiers;
      const y0 = trunkH + u0 * span * 0.86;
      const y1 = trunkH + u1 * span * 0.94;
      const outerX = (w * 0.5) * (1 - u0 * 0.74);
      const innerX = i === tiers - 1 ? 0.0 : outerX * 0.44;
      right.push([outerX, y0 + 0.02], [outerX * 0.94, y0 + (y1 - y0) * 0.26], [innerX, y1]);
    }
    const pts: Pt2[] = [[0, h]];
    for (let i = right.length - 1; i >= 0; i--) pts.push([right[i][0], right[i][1]]);
    for (let i = 0; i < right.length; i++) pts.push([-right[i][0], right[i][1]]);
    return pts;
  },
  blossomTree(r: () => number, w = 1.45, h = 2.05, trunkW = 0.22, lobes = 10): Pt2[] {
    const cy = h * 0.62;
    const rx = w * 0.5;
    const ry = h * 0.38;
    const ph = r() * Math.PI * 2;
    const half = trunkW * 0.5;
    const dt = Math.asin(Math.min(0.85, half / rx));
    const t0 = -Math.PI / 2 + dt;
    const t1 = Math.PI * 1.5 - dt;
    const pts: Pt2[] = [];
    const n = 58;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const s = Math.abs(Math.sin((lobes * t + ph) / 2));
      const rad = 0.86 + 0.16 * Math.pow(s, 0.58);
      pts.push([Math.cos(t) * rx * rad, cy + Math.sin(t) * ry * rad]);
    }
    const yJoin = Math.min(pts[0][1], pts[pts.length - 1][1]);
    pts.push([-half, Math.min(yJoin, cy - ry * 0.52)], [-half * 1.28, 0], [half * 1.28, 0], [half, Math.min(yJoin, cy - ry * 0.52)]);
    return pts;
  },
  hill(w = 4.2, h = 1.15, skew = 0.12, n = 40): Pt2[] {
    const out: Pt2[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = (u - 0.5) * w;
      const a = u * Math.PI;
      const wave = Math.sin(a) * (0.85 + 0.18 * Math.sin(a * 2 + skew * 5));
      out.push([x, Math.max(0, wave * h)]);
    }
    out[0][1] = 0;
    out[n][1] = 0;
    return out;
  },
  arch(w = 1.65, h = 1.75): Pt2[] {
    const out: Pt2[] = [];
    const hw = w * 0.5;
    const archY = h - hw;
    out.push([hw, 0], [hw, archY]);
    for (let i = 1; i <= 18; i++) {
      const a = (i / 18) * Math.PI;
      out.push([Math.cos(a) * hw, archY + Math.sin(a) * hw]);
    }
    out.push([-hw, archY], [-hw, 0]);
    return out;
  },
  archHole(w = 1.65, h = 1.75, legW = 0.34): Pt2[] {
    const hw = w * 0.5 - legW;
    const archY = h - w * 0.5;
    const hole: Pt2[] = [[hw, 0.02], [hw, archY]];
    for (let i = 1; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      hole.push([Math.cos(a) * hw, archY + Math.sin(a) * hw]);
    }
    hole.push([-hw, archY], [-hw, 0.02]);
    return hole;
  },
  flameTongue(w = 0.62, h = 0.92, tilt = 0.08): Pt2[] {
    // Organic sculpted cut-paper teardrop flame silhouette with playful side licks!
    return [
      [w * 0.32, 0.0],
      [w * 0.48, h * 0.22],
      [w * 0.44, h * 0.46],
      [w * 0.56, h * 0.58],
      [w * 0.28, h * 0.64],
      [w * 0.24 + tilt, h * 0.82],
      [tilt * 1.4, h],
      [-w * 0.20 + tilt, h * 0.78],
      [-w * 0.32, h * 0.58],
      [-w * 0.52, h * 0.52],
      [-w * 0.46, h * 0.26],
      [-w * 0.32, 0.0],
    ];
  },
};

export interface Box2D {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
}

export function bboxOf(pts: Pt2[]): Box2D {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: Math.max(1e-4, x1 - x0), h: Math.max(1e-4, y1 - y0) };
}

// ---------------------------------------------------------------------------
// Layered Cut-Paper Collage Canvas Printer (True Pixel-Mask Appliqué!)
// ---------------------------------------------------------------------------
export interface LayerOpts {
  shadow?: number;
  lip?: number;
  shade?: number;
  rim?: number;
  mottle?: number;
  depth?: number;
  alpha?: number;
  shadowColor?: string;
  lipColor?: string;
  shadeColor?: string;
  rimColor?: string;
  light?: [number, number];
}

export interface PaperPainter {
  g: CanvasRenderingContext2D;
  glowCtx: () => CanvasRenderingContext2D;
  box: Box2D;
  px: number;
  r: () => number;
  fill: (color: string) => void;
  gradient: (c0: string, c1: string, vertical?: boolean) => void;
  /** Draws one flat printed detail directly (eyes, fine ink lines, stitch ticks). */
  ink: (draw: (g: CanvasRenderingContext2D) => void) => void;
  /** Draws one physical cut-paper appliqué layer via pixel-mask shadow + sunlit lip + bevel shade! */
  layer: (draw: (g: CanvasRenderingContext2D) => void, opts?: LayerOpts) => void;
  /** Draws a glowing warm window/lantern/star/flame pane onto BOTH albedo and emissive glow map. */
  glowPane: (draw: (g: CanvasRenderingContext2D) => void, color?: string) => void;
}

export type CardPaintFn = (P: PaperPainter) => void;

function tracePoly(g: CanvasRenderingContext2D, pts: Pt2[]) {
  g.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) g.moveTo(pts[i][0], pts[i][1]);
    else g.lineTo(pts[i][0], pts[i][1]);
  }
  g.closePath();
}

export interface CardOptions {
  paint: CardPaintFn;
  thickness?: number;
  edgeColor?: string;
  pxPerUnit?: number;
  maxPx?: number;
  seed?: number;
  back?: "mirror" | "kraft";
  folds?: ("bottom" | "top" | "left" | "right")[];
  holes?: Pt2[][];
  geomPts?: Pt2[];
  materials?: THREE.MeshLambertMaterial[];
  glowColor?: string;
  glowIntensity?: number;
  contactTint?: string;
  baseColorHint?: string;
  noShadow?: boolean;
}

export function makeCard(pts: Pt2[], opts: CardOptions): THREE.Mesh {
  const stock = getPaperStock();
  const thickness = opts.thickness ?? 0.044;
  const pxPerUnit = opts.pxPerUnit ?? 128;
  const maxPx = opts.maxPx ?? 640;
  const seed = opts.seed ?? 1;
  const folds = opts.folds ?? ["bottom"];
  const holes = opts.holes ?? [];

  const shape = new THREE.Shape((opts.geomPts ?? pts).map(([x, y]) => new THREE.Vector2(x, y)));
  if (holes.length) {
    shape.holes.push(...holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)))));
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -thickness * 0.5);

  const splitLids = () => {
    const lids = geo.groups.find((gr) => gr.materialIndex === 0);
    const sides = geo.groups.find((gr) => gr.materialIndex === 1);
    if (!lids || !sides) return;
    geo.clearGroups();
    geo.addGroup(lids.start, lids.count / 2, 2); // back lid
    geo.addGroup(lids.start + lids.count / 2, lids.count / 2, 0); // front lid
    geo.addGroup(sides.start, sides.count, 1); // cut cardstock rim
  };

  if (opts.materials) {
    if (opts.materials.length > 2) splitLids();
    const mesh = new THREE.Mesh(geo, opts.materials);
    mesh.castShadow = !opts.noShadow;
    mesh.receiveShadow = !opts.noShadow;
    mesh.userData.card = true;
    return mesh;
  }

  const box = bboxOf(pts);
  const ppu = Math.min(pxPerUnit, maxPx / Math.max(box.w, box.h));
  const W = Math.max(8, Math.ceil(box.w * ppu));
  const H = Math.max(8, Math.ceil(box.h * ppu));

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const r = prng(seed * 7919 + 13);

  g.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
  g.lineCap = "round";
  g.lineJoin = "round";
  const px = 1 / ppu;
  const depthPx = (k = 1) => Math.max(1.6, Math.min(10, 0.045 * ppu * k));

  let glowCanvas: HTMLCanvasElement | null = null;
  let _glowCtx: CanvasRenderingContext2D | null = null;
  const ensureGlow = () => {
    if (!glowCanvas) {
      glowCanvas = document.createElement("canvas");
      glowCanvas.width = W;
      glowCanvas.height = H;
      _glowCtx = glowCanvas.getContext("2d")!;
      _glowCtx.fillStyle = "#000000";
      _glowCtx.fillRect(0, 0, W, H);
      _glowCtx.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
      _glowCtx.lineCap = "round";
      _glowCtx.lineJoin = "round";
    }
    return _glowCtx!;
  };

  const P: PaperPainter = {
    g,
    glowCtx: ensureGlow,
    box,
    px,
    r,
    fill(color: string) {
      g.fillStyle = color;
      g.fillRect(box.x0 - 0.5, box.y0 - 0.5, box.w + 1, box.h + 1);
    },
    gradient(c0: string, c1: string, vertical = true) {
      const gr = vertical
        ? g.createLinearGradient(0, box.y0, 0, box.y1)
        : g.createLinearGradient(box.x0, 0, box.x1, 0);
      gr.addColorStop(0, c0);
      gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.fillRect(box.x0 - 0.5, box.y0 - 0.5, box.w + 1, box.h + 1);
    },
    ink(draw) {
      g.save();
      draw(g);
      g.restore();
    },
    layer(draw, lOpts = {}) {
      const M = getScratch(0, W, H);
      const mg = M.getContext("2d", { willReadFrequently: true })!;
      mg.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
      mg.lineCap = "round";
      mg.lineJoin = "round";
      draw(mg);
      compositeAppliqueLayer(
        g,
        M,
        W,
        H,
        {
          depth: depthPx(lOpts.depth ?? 1),
          shadow: lOpts.shadow ?? 1,
          lip: lOpts.lip ?? 1,
          shade: lOpts.shade ?? 0.9,
          rim: lOpts.rim ?? 0,
          mottle: lOpts.mottle ?? 0.35,
          alpha: lOpts.alpha ?? 1,
          light: lOpts.light ?? [-0.55, 0.83],
          shadowColor: lOpts.shadowColor ?? "rgba(48,24,8,0.44)",
          lipColor: lOpts.lipColor ?? "#fff4db",
          shadeColor: lOpts.shadeColor ?? "#2c1508",
          rimColor: lOpts.rimColor ?? "#f4e5c4",
        },
        r,
      );
    },
    glowPane(draw, color = "#ffe596") {
      g.save();
      g.fillStyle = color;
      draw(g);
      g.restore();
      const gc = ensureGlow();
      gc.save();
      gc.fillStyle = "#ffffff";
      draw(gc);
      gc.restore();
    },
  };

  g.save();
  tracePoly(g, pts);
  g.clip();
  opts.paint(P);

  // Bottom crease contact darkening (grounds the card physically onto the printed page!)
  const [cr, cg, cb] = hexToRgb(opts.contactTint ?? "#3b2210");
  const contactH = Math.min(box.h * 0.25, 0.32);
  const cGrad = g.createLinearGradient(0, box.y0, 0, box.y0 + contactH);
  cGrad.addColorStop(0, `rgba(${cr},${cg},${cb},0.22)`);
  cGrad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  g.fillStyle = cGrad;
  g.fillRect(box.x0 - 0.5, box.y0 - 0.1, box.w + 1, contactH + 0.1);

  // Multiply tactile fibrous cardstock grain over the whole printed card
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.44;
  const pat = g.createPattern(stock.sheet, "repeat");
  if (pat) {
    g.fillStyle = pat;
    g.fillRect(0, 0, W, H);
  }
  g.restore();

  // Signature xikhar/papercraft cut-edge rim: thin dark-umber silhouette + pale sunlit upper-left inner lip!
  const eps = 1e-3 * Math.max(box.w, box.h);
  const isFoldSeg = (a: Pt2, b: Pt2) =>
    folds.some((f) =>
      (f === "bottom" && Math.abs(a[1] - box.y0) < eps && Math.abs(b[1] - box.y0) < eps) ||
      (f === "top" && Math.abs(a[1] - box.y1) < eps && Math.abs(b[1] - box.y1) < eps) ||
      (f === "left" && Math.abs(a[0] - box.x0) < eps && Math.abs(b[0] - box.x0) < eps) ||
      (f === "right" && Math.abs(a[0] - box.x1) < eps && Math.abs(b[0] - box.x1) < eps),
    );

  const drawCutRim = (ring: Pt2[]) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if (isFoldSeg(a, b)) continue;
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.hypot(ex, ey);
      if (len < 1e-5) continue;
      const nx = ey / len;
      const ny = -ex / len;
      const lit = Math.max(0, nx * -0.55 + ny * 0.83);
      if (lit > 0.15) {
        g.strokeStyle = `rgba(255,246,225,${0.52 * lit})`;
        g.lineWidth = Math.max(3.8 * px, 0.028);
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.stroke();
      }
      g.strokeStyle = "rgba(48,28,14,0.85)";
      g.lineWidth = Math.max(2.2 * px, 0.017);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    }
  };

  drawCutRim(pts);
  for (const h of holes) drawCutRim(h);
  g.restore();

  const k = 1 + (r() * 2 - 1) * 0.032;
  const sheetTint = new THREE.Color().setRGB(k, k, k * 0.992);

  const makeFaceMat = (isBack: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    // ExtrudeGeometry assigns identical (x, y) UVs to BOTH front and back lids — NEVER negate repeat.x!
    tex.repeat.set(1 / box.w, 1 / box.h);
    tex.offset.set(-box.x0 / box.w, -box.y0 / box.h);

    let emTex: THREE.CanvasTexture | null = null;
    if (glowCanvas) {
      emTex = new THREE.CanvasTexture(glowCanvas);
      emTex.colorSpace = THREE.SRGBColorSpace;
      emTex.repeat.copy(tex.repeat);
      emTex.offset.copy(tex.offset);
    }

    const m = createPaperMaterial({
      map: tex,
      normalMap: stock.normalMap,
      normalScale: 0.68,
      emissive: emTex ? (opts.glowColor ?? "#ffcb66") : null,
      emissiveMap: emTex,
      emissiveIntensity: opts.glowIntensity ?? 1.85,
    });
    m.color.copy(sheetTint);
    if (isBack) m.color.multiplyScalar(0.97);
    return m;
  };

  const sideMat = createPaperMaterial({
    color: opts.edgeColor ?? edgeColorFor(opts.baseColorHint ?? "#c9b392"),
    map: stock.map,
    normalMap: stock.normalMap,
    normalScale: 0.25,
  });

  const mats: THREE.MeshLambertMaterial[] = [makeFaceMat(false), sideMat];
  if (opts.back === "mirror") {
    mats.push(makeFaceMat(true));
    splitLids();
  } else {
    const backMat = createPaperMaterial({
      color: mixHex(opts.baseColorHint ?? "#d2bfa0", "#e9d7b6", 0.55),
      map: stock.map,
      normalMap: stock.normalMap,
      normalScale: 0.4,
    });
    mats.push(backMat);
    splitLids();
  }

  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = !opts.noShadow;
  mesh.receiveShadow = !opts.noShadow;
  mesh.userData.card = true;
  return mesh;
}

// ---------------------------------------------------------------------------
// Slotted 90° Cross-Card (+ Folded Cream Glue Tabs like material-close.jpg!)
// ---------------------------------------------------------------------------
function clipHalf(pts: Pt2[], side: 1 | -1): Pt2[] {
  const out: Pt2[] = [];
  const inside = (p: Pt2) => p[0] * side >= -1e-5;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const denom = a[0] - b[0];
      if (Math.abs(denom) > 1e-6) {
        const t = a[0] / denom;
        out.push([0, a[1] + (b[1] - a[1]) * t]);
      }
    }
  }
  return out;
}

let cachedTabMat: THREE.MeshLambertMaterial | null = null;
export function getGlueTabMat(): THREE.MeshLambertMaterial {
  if (cachedTabMat) return cachedTabMat;
  const stock = getPaperStock();
  cachedTabMat = createPaperMaterial({ color: "#ede0c6", map: stock.map, normalMap: stock.normalMap, normalScale: 0.35 });
  cachedTabMat.polygonOffset = true;
  cachedTabMat.polygonOffsetFactor = -1;
  cachedTabMat.polygonOffsetUnits = -1;
  cachedTabMat.userData.cached = true;
  return cachedTabMat;
}

export function addGlueTabs(group: THREE.Group, width = 0.20, thickness = 0.044) {
  const tabGeo = new THREE.BoxGeometry(width, 0.012, 0.11);
  const tabF = new THREE.Mesh(tabGeo, getGlueTabMat());
  tabF.position.set(0, 0.011, thickness * 0.5 + 0.055);
  tabF.rotation.x = 0.02;
  tabF.receiveShadow = true;
  tabF.userData.quietInk = true;
  const tabB = tabF.clone();
  tabB.position.z = -(thickness * 0.5 + 0.055);
  tabB.rotation.x = -0.02;
  group.add(tabF, tabB);
}

export function crossCard(
  pts: Pt2[],
  opts: CardOptions & { glueTabs?: boolean; angleDeg?: number } = { paint: () => {} },
): THREE.Group {
  const thickness = opts.thickness ?? 0.044;
  const group = new THREE.Group();
  const front = makeCard(pts, { ...opts, back: "mirror", thickness });
  const frontMats = front.material as THREE.MeshLambertMaterial[];
  const darkerMats = frontMats.map((m) => {
    const c = clonePaperMaterial(m);
    c.color.multiplyScalar(0.91);
    return c;
  });

  const halves: THREE.Group[] = [];
  for (const side of [1, -1] as const) {
    const halfPts = clipHalf(pts, side);
    if (halfPts.length < 3) continue;
    const m = makeCard(pts, { ...opts, geomPts: halfPts, materials: darkerMats, thickness });
    const piv = new THREE.Group();
    piv.position.z = side * thickness * 1.02;
    piv.add(m);
    halves.push(piv);
  }
  group.add(front, ...halves);

  if (opts.glueTabs !== false) addGlueTabs(group, 0.20, thickness);

  const openRad = ((opts.angleDeg ?? 90) * Math.PI) / 180;
  group.userData.follow = (p: number) => {
    const k = Math.min(1, Math.max(0, (p - 0.12) / 0.72));
    const e = k * k * (3 - 2 * k);
    for (const h of halves) h.rotation.y = -openRad * e;
  };
  group.userData.follow(1);
  return group;
}

export function fanCard(
  pts: Pt2[],
  opts: CardOptions & { rearScale?: number; rearShift?: number; dz?: number; glueTabs?: boolean },
): THREE.Group {
  const box = bboxOf(pts);
  const s = opts.rearScale ?? 1.08;
  const shift = (opts.rearShift ?? 0.12) * box.w;
  const dz = opts.dz ?? -Math.max(0.11, box.h * 0.12);
  const g = new THREE.Group();
  const front = makeCard(pts, { ...opts, back: "mirror" });
  const rear = makeCard(pts, { ...opts, back: "mirror", seed: (opts.seed ?? 1) + 7 });
  for (const m of rear.material as THREE.MeshLambertMaterial[]) m.color.multiplyScalar(0.86);
  rear.scale.set(s, s, 1);
  rear.rotation.y = Math.PI; // mirrors silhouette with positive winding & crisp back:"mirror" art!
  rear.position.set(shift, 0, dz);
  g.add(rear, front);
  if (opts.glueTabs !== false) addGlueTabs(g, Math.min(0.24, box.w * 0.25), opts.thickness ?? 0.04);
  return g;
}

/**
 * Clean 3D Folded Rectangular Paper Column / Box Tube (4 closed cardstock walls + lid).
 * Used for brick chimneys, lantern glass heads, trunks, etc. — ZERO intersecting cross-cards!
 */
export function foldedBoxTube(
  w: number,
  h: number,
  d: number,
  opts: {
    paint: CardPaintFn;
    lidPaint?: CardPaintFn;
    baseColorHint?: string;
    glowColor?: string;
    glowIntensity?: number;
    thickness?: number;
    seed?: number;
  },
): THREE.Group {
  const g = new THREE.Group();
  const t = opts.thickness ?? 0.026;
  const seed = opts.seed ?? 1;
  const base = {
    thickness: t,
    baseColorHint: opts.baseColorHint ?? "#9e5442",
    glowColor: opts.glowColor,
    glowIntensity: opts.glowIntensity,
    folds: ["bottom", "left", "right"] as ("bottom" | "left" | "right")[],
  };
  const front = makeCard(paperShape.rect(w, h), { ...base, seed, paint: opts.paint });
  front.position.z = d * 0.5;
  const back = makeCard(paperShape.rect(w, h), { ...base, materials: front.material as THREE.MeshLambertMaterial[], paint: opts.paint });
  back.position.z = -d * 0.5;
  back.rotation.y = Math.PI;
  // Inset side walls cleanly between front & back cards so zero vertical corner faces ever Z-fight!
  const innerD = Math.max(0.03, d - t * 1.12);
  const sideR = makeCard(paperShape.rect(innerD, h), { ...base, seed: seed + 2, paint: opts.paint });
  sideR.position.x = w * 0.5 - t * 0.52;
  sideR.rotation.y = Math.PI * 0.5;
  const sideL = makeCard(paperShape.rect(innerD, h), { ...base, materials: sideR.material as THREE.MeshLambertMaterial[], paint: opts.paint });
  sideL.position.x = -(w * 0.5 - t * 0.52);
  sideL.rotation.y = -Math.PI * 0.5;
  g.add(front, back, sideR, sideL);
  if (opts.lidPaint) {
    const lid = makeCard(paperShape.rect(w + 0.05, d + 0.05), {
      thickness: t,
      seed: seed + 4,
      baseColorHint: opts.baseColorHint,
      folds: [],
      paint: opts.lidPaint,
    });
    lid.rotation.x = -Math.PI * 0.5;
    lid.position.set(0, h + t * 0.54, d * 0.5 + 0.025);
    g.add(lid);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Real 3D Folded Paper Gift Box (6 folded cardstock walls + 3D cut-paper ribbon bow!)
// ---------------------------------------------------------------------------
export function foldedGiftBox(
  w: number,
  h: number,
  d: number,
  boxColor: string,
  ribbonColor: string,
  seed = 1,
): THREE.Group {
  const g = new THREE.Group();
  const paintWrap = (P: PaperPainter) => {
    const { box } = P;
    P.fill(boxColor);
    // Subtle printed holiday stripes / dots
    P.ink((ctx) => {
      ctx.fillStyle = rgbaHex(shadePaper(boxColor, 0.22), 0.35);
      for (let x = box.x0 + 0.06; x < box.x1; x += 0.14) {
        ctx.fillRect(x, box.y0, 0.035, box.h);
      }
    });
    // Cut-paper ribbon bands crossing the box!
    P.layer((ctx) => {
      ctx.fillStyle = ribbonColor;
      const rw = Math.min(box.w, box.h) * 0.20;
      ctx.fillRect((box.x0 + box.x1 - rw) * 0.5, box.y0, rw, box.h);
      ctx.fillRect(box.x0, (box.y0 + box.y1 - rw) * 0.5, box.w, rw);
    }, { shadow: 0.7, depth: 0.8 });
  };

  const t = 0.024;
  const front = makeCard(paperShape.rect(w, h), { thickness: t, seed, baseColorHint: boxColor, paint: paintWrap, folds: ["bottom", "left", "right"] });
  front.position.z = d * 0.5;
  const back = makeCard(paperShape.rect(w, h), { thickness: t, materials: front.material as THREE.MeshLambertMaterial[], paint: paintWrap });
  back.position.z = -d * 0.5;
  back.rotation.y = Math.PI;

  // Clean non-overlapping miter inset on left/right walls + lifted lid so ZERO box corners or top edges ever Z-fight!
  const innerD = Math.max(0.04, d - t * 1.12);
  const sideR = makeCard(paperShape.rect(innerD, h), { thickness: t, seed: seed + 2, baseColorHint: boxColor, paint: paintWrap, folds: ["bottom", "left", "right"] });
  sideR.position.x = w * 0.5 - t * 0.52;
  sideR.rotation.y = Math.PI * 0.5;
  const sideL = makeCard(paperShape.rect(innerD, h), { thickness: t, materials: sideR.material as THREE.MeshLambertMaterial[], paint: paintWrap });
  sideL.position.x = -(w * 0.5 - t * 0.52);
  sideL.rotation.y = -Math.PI * 0.5;

  const lid = makeCard(paperShape.rect(w + 0.045, d + 0.045), { thickness: t, seed: seed + 4, baseColorHint: boxColor, paint: paintWrap, folds: [] });
  lid.rotation.x = -Math.PI * 0.5;
  lid.position.set(0, h + t * 0.55, d * 0.5 + 0.0225);

  // Layered 3D paper ribbon bow (two angled curved paper loops + center knot — NO cross-slice!)
  const bowG = new THREE.Group();
  const loopPts: Pt2[] = [
    [0, 0.02], [0.16, 0.0], [0.22, 0.08], [0.18, 0.19], [0.06, 0.16], [0, 0.08],
    [-0.06, 0.16], [-0.18, 0.19], [-0.22, 0.08], [-0.16, 0.0],
  ];
  const bowFront = makeCard(loopPts, {
    thickness: 0.022,
    seed: seed + 6,
    back: "mirror",
    folds: [],
    baseColorHint: ribbonColor,
    paint(P) {
      P.fill(ribbonColor);
      P.layer((ctx) => {
        ctx.fillStyle = shadePaper(ribbonColor, 0.20);
        ctx.beginPath();
        ctx.arc(0, 0.09, 0.055, 0, Math.PI * 2);
        ctx.fill();
      }, { shadow: 0.55, depth: 0.7 });
    },
  });
  const bowRear = makeCard(loopPts, {
    thickness: 0.020,
    seed: seed + 8,
    back: "mirror",
    folds: [],
    baseColorHint: shadePaper(ribbonColor, -0.14),
    paint(P) {
      P.fill(shadePaper(ribbonColor, -0.14));
    },
  });
  bowRear.position.z = -0.042;
  bowRear.scale.set(0.92, 0.92, 1);
  bowG.add(bowRear, bowFront);
  bowG.scale.setScalar(Math.min(w, d) * 1.45);
  bowG.position.set(0, h + t + 0.008, 0.015);

  g.add(front, back, sideR, sideL, lid, bowG);
  return g;
}

// ---------------------------------------------------------------------------
// 3D Folded Paper Volume (Gable Cottage / Bakery / Conservatory)
// ---------------------------------------------------------------------------
export interface BoxFoldOptions {
  w: number;
  d: number;
  wallH: number;
  roofH: number;
  overhang?: number;
  thickness?: number;
  seed?: number;
  paints: {
    front: CardPaintFn;
    gable: CardPaintFn;
    roof: CardPaintFn;
  };
  baseColorHint?: string;
  roofColorHint?: string;
  glowColor?: string;
  glowIntensity?: number;
}

export function boxFold(opts: BoxFoldOptions): THREE.Group {
  const { w, d, wallH, roofH, overhang = 0.18, thickness = 0.046, seed = 1, paints } = opts;
  const g = new THREE.Group();
  const baseOpts = {
    thickness,
    pxPerUnit: 140,
    back: "kraft" as const,
    glowColor: opts.glowColor ?? "#ffcb62",
    glowIntensity: opts.glowIntensity ?? 2.2,
    baseColorHint: opts.baseColorHint ?? "#b56a46",
  };

  const front = makeCard(paperShape.rect(w, wallH), {
    ...baseOpts,
    seed,
    paint: paints.front,
    folds: ["bottom", "left", "right"],
  });

  const makeGable = (side: 1 | -1) => {
    const raw: Pt2[] = [[-d / 2, 0], [d / 2, 0], [d / 2, wallH], [0, wallH + roofH], [-d / 2, wallH]];
    const pts: Pt2[] = raw.map(([x, y]) => [(x + d / 2) * side, y]);
    const ordered = side > 0 ? pts : pts.slice().reverse();
    const card = makeCard(ordered, {
      ...baseOpts,
      seed: seed + (side > 0 ? 3 : 5),
      paint: paints.gable,
      folds: side > 0 ? ["bottom", "left"] : ["bottom", "right"],
    });
    const pv = new THREE.Group();
    pv.position.set((side * w) / 2, 0, -thickness);
    pv.add(card);
    return pv;
  };

  const right = makeGable(1);
  const left = makeGable(-1);

  // Back wall so 360° orbiting NEVER shows an empty hollow back!
  const backWall = makeCard(paperShape.rect(w, wallH), {
    ...baseOpts,
    seed: seed + 11,
    paint: paints.gable,
    folds: ["bottom", "left", "right"],
  });
  backWall.position.set(0, 0, -d - thickness);
  backWall.rotation.y = Math.PI;

  const phi = Math.atan2(roofH, d / 2);
  const slopeLen = Math.hypot(d / 2, roofH);
  const fullLen = slopeLen + overhang;

  const roofF = new THREE.Group();
  roofF.position.set(0, wallH, thickness * 1.1);
  roofF.add(
    makeCard(
      paperShape.rect(w + 2 * overhang, fullLen).map(([x, y]): Pt2 => [x, y - overhang]),
      { ...baseOpts, baseColorHint: opts.roofColorHint ?? "#eef2f8", seed: seed + 7, paint: paints.roof, folds: ["top"] },
    ),
  );
  const roofB = new THREE.Group();
  roofB.position.set(0, slopeLen, 0);
  roofB.add(
    makeCard(paperShape.rect(w + 2 * overhang, fullLen), {
      ...baseOpts,
      baseColorHint: opts.roofColorHint ?? "#eef2f8",
      seed: seed + 9,
      paint: paints.roof,
      folds: ["bottom"],
    }),
  );
  roofF.add(roofB);

  const ridge = new THREE.Group();
  ridge.position.set(0, slopeLen, thickness * 1.5);
  roofF.add(ridge);

  g.add(front, right, left, backWall, roofF);
  g.userData.ridge = ridge;

  const sm = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  g.userData.follow = (p: number) => {
    const k1 = sm(0.1, 0.6, p);
    const k2 = sm(0.45, 0.95, p);
    right.rotation.y = Math.PI - (Math.PI / 2) * k1;
    left.rotation.y = -Math.PI + (Math.PI / 2) * k1;
    backWall.visible = p > 0.55;
    roofF.rotation.x = -(Math.PI / 2 - phi) * k2;
    roofB.rotation.x = -2 * phi * k2;
    ridge.rotation.x = -roofF.rotation.x;
  };
  g.userData.follow(1);
  return g;
}

// ---------------------------------------------------------------------------
// Intricate Lacy Kirigami Cut-Paper Snowflake Texture (for 3D spinning snow!)
// ---------------------------------------------------------------------------
let cachedSnowflakeTex: THREE.CanvasTexture | null = null;

export function getKirigamiSnowflakeTexture(): THREE.CanvasTexture {
  if (cachedSnowflakeTex) return cachedSnowflakeTex;
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  g.translate(S / 2, S / 2);
  g.lineCap = "round";
  g.lineJoin = "round";

  // Crisp ivory-cream kirigami paper silhouette with thin warm umber outline
  const drawBranches = (color: string, extraW: number) => {
    g.strokeStyle = color;
    g.fillStyle = color;
    for (let k = 0; k < 6; k++) {
      g.save();
      g.rotate((k / 6) * Math.PI * 2);
      g.lineWidth = 5.5 + extraW;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -52);
      g.stroke();

      // Symmetrical kirigami V-chevrons along each spoke
      g.lineWidth = 4.2 + extraW;
      for (const [y, len] of [[-22, 16], [-37, 13]] as const) {
        g.beginPath();
        g.moveTo(-len, y - 10);
        g.lineTo(0, y);
        g.lineTo(len, y - 10);
        g.stroke();
      }
      // Diamond kirigami tip crystal
      g.beginPath();
      g.moveTo(0, -58);
      g.lineTo(6 + extraW * 0.4, -49);
      g.lineTo(0, -40);
      g.lineTo(-(6 + extraW * 0.4), -49);
      g.closePath();
      g.fill();
      g.restore();
    }
    // Center hexagonal paper rosette
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const rad = 14 + extraW * 0.5;
      if (k === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    g.closePath();
    g.fill();
  };

  drawBranches("rgba(52,34,20,0.75)", 3.2);
  drawBranches("#f8f4ea", 0);
  // Cut out delicate central diamond void (authentic scissor-cut kirigami!)
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(0, 0, 5.5, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedSnowflakeTex = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// Spring-Driven Pop-Up Book Crease Hinge (`FlapSpring`)
// ---------------------------------------------------------------------------
export interface PaperHinge {
  group: THREE.Group;
  pivot: THREE.Group;
  update: (t: number) => void;
}

export function paperHinge(
  child: THREE.Object3D,
  opts: {
    x: number;
    z: number;
    y?: number;
    yaw?: number;
    delay?: number;
    rest?: number;
    swayAmp?: number;
    swaySpeed?: number;
    phase?: number;
  },
): PaperHinge {
  const yawG = new THREE.Group();
  yawG.position.set(opts.x, opts.y ?? 0, opts.z);
  yawG.rotation.y = opts.yaw ?? 0;

  const pivot = new THREE.Group();
  pivot.add(child);
  yawG.add(pivot);

  const flat = -Math.PI / 2 + 0.015;
  const rest = opts.rest ?? 0;
  const delay = opts.delay ?? 0;
  const swayAmp = opts.swayAmp ?? 0.022;
  const swaySpeed = opts.swaySpeed ?? 1.45;
  const phase = opts.phase ?? opts.x * 0.7 + opts.z * 0.5;

  const omega = 9.2;
  const zeta = 0.44;
  const wd = omega * Math.sqrt(1 - zeta * zeta);

  const evalSpring = (u: number): number => {
    if (u <= 0) return 0;
    if (u >= 2.2) return 1;
    const env = Math.exp(-zeta * omega * u);
    return 1 - env * (Math.cos(wd * u) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * u));
  };

  const update = (t: number) => {
    const p = evalSpring(t - delay);
    const sway = swayAmp > 0 ? Math.sin(t * swaySpeed + phase) * swayAmp * Math.min(1, Math.max(0, p)) : 0;
    pivot.rotation.x = flat + (rest - flat) * p - sway;
    const follow = child.userData.follow as ((v: number) => void) | undefined;
    if (follow) follow(Math.max(0, Math.min(1.15, p)));
  };

  update(2.5);
  return { group: yawG, pivot, update };
}
