// 1:1 High-Fidelity WebGL2 port of @thebuggeddev's "Realistic 3D Oak Tree":
//  · Exact sculpted oak trunk, exposed flared roots, gnarled boughs & 2,400 ranked outer twigs (1 draw call)
//  · Exact 30 botanical shoot prototypes × up to 22,000 ranked shoots = ~224,000 real individual 3D oak leaves
//    using @thebuggeddev's exact 6 lobed oak leaf outlines, vein maps (`skin.json`), and baked canopy lighting (`light-2.json`)!
//  · Real 44-bough + 587-side-branch damped spring-beam physics (`OakSway`) with live mouse-hover & tap canopy brushing!
//  · Full season & color support: English Oak summer, spring, delicate 5-petal sakura, multi-hue autumn, snowy winter & any custom color!
import * as THREE from "three";
import { mix, toneFor, type ColorName, type HeroTreeSeason } from "@/lib/flower-spec";
import { random, softDisc } from "./flora";
import { OakSway } from "./oak-sway";
import { buildHeroOakDecor, type OakDecorResult } from "./hero-oak-decor";

export interface TreePhotoAnchor {
  /** Branch attachment point in tree-group space (relative to heroOak.group origin). */
  x: number;
  y: number;
  z: number;
  /** Twine cord drop length from branch down to top of the hanging Polaroid. */
  drop: number;
  /** Natural yaw so the hanging Polaroid faces warmly toward the viewer. */
  yaw: number;
}

export interface HeroOakOptions {
  season: HeroTreeSeason;
  color?: ColorName;
  /** Target world height of the towering oak (default 6.6 units -> 6x-10x taller than meadow flowers & characters!). */
  height?: number;
  /** True on mobile / low-power GPUs: uses the top 10,500 ranked shoots (~107k real leaves) for smooth 60 FPS. */
  lite?: boolean;
  /** True when stacked with other heavy systems (aurora, flower field, multiple characters): trims invisible overdraw while keeping the exact lush crown silhouette. */
  heavyScene?: boolean;
  night?: boolean;
  sunset?: boolean;
  snow?: boolean;
  seed?: number;
  wind?: { value: number };
  blossoms?: boolean;
  /** Warm glowing lanterns hanging on cords from real lower/mid oak boughs. */
  hangingLanterns?: boolean;
  /** Draped catenary fairy/string lights twinkling gently across the oak boughs. */
  fairyLights?: boolean;
  /** Carved dark-wood & wrought-iron flaming meadow torches encircling the clearing. */
  torches?: boolean;
  /** Interactive flower-draped wooden rope swing hanging from a sturdy side oak bough. */
  swing?: boolean;
  /** Carved heart + initials etched flush onto the oak trunk bark. */
  carvedHeart?: boolean;
  /** Initials text to carve inside the bark heart (e.g. "A ♥ S"). */
  carvedText?: string;
  /** Japanese Tanabata wish ribbons / tanzaku strips fluttering from the boughs. */
  wishRibbons?: boolean;
  /** Cascading wisteria / glowing willow flower vines draping down from the oak skirt. */
  wisteria?: boolean;
  /** Glass furin wind chimes & crystal suncatcher prisms dangling from the boughs. */
  windChimes?: boolean;
  /** Hanging glass mason jars glowing with swirling tiny fireflies. */
  fireflyJars?: boolean;
  /** Cozy under-tree picnic blanket with throw pillows, wicker basket & candles. */
  picnic?: boolean;
  /** Storybook stone-ringed campfire with crackling flames & rising embers. */
  campfire?: boolean;
  /** Mossy stepping-stone path lined with glowing fairy mushrooms leading to the oak. */
  stonePath?: boolean;
  /** Soft volumetric sunbeams / god rays slanting down through the lacy oak canopy. */
  sunbeams?: boolean;
  /** Primary flower accent color hex for harmonizing picnic blanket, swing blooms, etc. */
  accentHex?: string;
}

export interface HeroOakHandle {
  group: THREE.Group;
  update: (timeSec: number, dtSec?: number) => void;
  /** Interactive canopy brush/tap: ray & push direction in WORLD space; physically bends branches & shakes loose leaves! */
  brushWorld: (worldOrigin: THREE.Vector3, worldDir: THREE.Vector3, worldPush: THREE.Vector3, force: number, wide?: number) => boolean;
  /** Tests if a click/tap ray hit the interactive wooden rope swing and pushes it if so! */
  tapSwing: (ray: THREE.Raycaster) => boolean;
  /** Live-updates the carved bark heart initials when To/From names change. */
  setCarvedText: (text: string) => void;
  /** Returns well-spaced lower-bough hang points (in heroOak.group space) for dangling Polaroids cleanly under the canopy. */
  getPhotoAnchors: (count: number) => TreePhotoAnchor[];
  dispose: () => void;
  ready: Promise<void>;
}

interface ParsedOakV2 {
  woodGeo: THREE.BufferGeometry;
  shoots: number;
  protos: number;
  boughs: number;
  sides: number;
  twig: number;
  qmax: number;
  beam: Float32Array;
  protoCount: Uint8Array;
  protoLeaf: Float32Array;
  shootPos: Uint16Array;
  shootAxis: Int8Array;
  shootMeta: Uint8Array;
  shootHang: Uint8Array;
  shootSide: Uint16Array;
  shootChroma: Uint8Array;
  protoGeos: THREE.BufferGeometry[];
}

let cachedV2Promise: Promise<ParsedOakV2> | null = null;
let cachedBarkTex: THREE.Texture | null = null;
let cachedLeaf6Tex: THREE.Texture | null = null;
let cachedSakura6Tex: THREE.Texture | null = null;

function loadTexCached(url: string, linear: boolean, repeat = false): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

function getTextures() {
  if (!cachedBarkTex) cachedBarkTex = loadTexCached("/models/oak-bark.png", true, true);
  if (!cachedLeaf6Tex) cachedLeaf6Tex = loadTexCached("/models/oak-leaf-6.png", true, false);
  if (!cachedSakura6Tex) cachedSakura6Tex = loadTexCached("/models/sakura-petal-6.png", true, false);
  return { bark: cachedBarkTex, oakLeaf6: cachedLeaf6Tex, sakura6: cachedSakura6Tex };
}

/** Builds the 30 exact botanical shoot prototype geometries (each containing its ~10 individual 3D oak leaf blades). */
function buildPrototypeGeometries(protos: number, protoCount: Uint8Array, protoLeaf: Float32Array, twigR: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  let no = 0;
  for (let k = 0; k < protos; k++) {
    const a = protoCount[k * 3];
    const nd = protoLeaf.subarray(no * 14, (no + a) * 14);
    no += a;

    const pos: number[] = [];
    const uv: number[] = [];
    const foot: number[] = [];
    const dir: number[] = [];
    const nrm: number[] = [];
    const meta: number[] = [];
    const idx: number[] = [];

    // 4-vertex (2-triangle) crisp individual 3D blade per leaf: px in [0, 1], py in [-0.5, 0.5]
    const quad: [number, number, number, number][] = [
      [0, -0.5, 0, 0],
      [1, -0.5, 1, 0],
      [1,  0.5, 1, 1],
      [0,  0.5, 0, 1],
    ];

    for (let i = 0; i < a; i++) {
      const o = i * 14;
      const base = i * 4;
      const fx = nd[o] * twigR, fy = nd[o + 1] * twigR, fz = nd[o + 2];
      const dx = nd[o + 3], dy = nd[o + 4], dz = nd[o + 5];
      const nx = nd[o + 6], ny = nd[o + 7], nz = nd[o + 8];
      const len = nd[o + 9];
      const bend = nd[o + 10];
      const fold = nd[o + 11];
      const tone = nd[o + 12];
      const form = Math.round(nd[o + 13]) % 6;

      for (const [px, py, u, v] of quad) {
        pos.push(px, py, 0);
        uv.push(u, v);
        foot.push(fx, fy, fz);
        dir.push(dx, dy, dz);
        nrm.push(nx, ny, nz);
        // Pack leaf length, bend, fold, and form+tone into one vec4!
        meta.push(len, bend, fold, form + Math.min(0.95, Math.max(0.02, tone)) * 0.1 + i * 0.001);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aLeafFoot", new THREE.Float32BufferAttribute(foot, 3));
    g.setAttribute("aLeafDir", new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute("aLeafNrm", new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute("aLeafMeta", new THREE.Float32BufferAttribute(meta, 4));
    g.setIndex(idx);
    g.userData.shared = true;
    g.userData.cached = true;
    out.push(g);
  }
  return out;
}

/** Loads & caches our v2 1:1 oak binary pack (`public/models/hero-oak.bin`). */
export function loadHeroOakData(): Promise<ParsedOakV2> {
  if (cachedV2Promise) return cachedV2Promise;
  cachedV2Promise = (async () => {
    const res = await fetch("/models/hero-oak.bin");
    if (!res.ok) throw new Error(`hero-oak.bin HTTP ${res.status}`);
    const raw = await res.arrayBuffer();
    const magic = new Uint8Array(raw, 0, 2);
    const buf = magic[0] === 0x1f && magic[1] === 0x8b
      ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
      : raw;

    const dv = new DataView(buf);
    const headerLen = dv.getUint32(0, true);
    const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headerLen)).replace(/\0+$/, "")) as {
      v: number;
      woodVerts: number;
      woodIndices: number;
      shoots: number;
      protos: number;
      boughs: number;
      sides: number;
      twig: number;
      qmax: number;
      beamLen: number;
      protoCountLen: number;
      protoLeafLen: number;
    };

    const align4 = (n: number) => (n + 3) & ~3;
    let off = 4 + headerLen;
    const read = <T extends ArrayBufferView>(Ctor: new (b: ArrayBuffer, o: number, l: number) => T, count: number, bpe: number): T => {
      const out = new Ctor(buf, off, count);
      off += align4(count * bpe);
      return out;
    };

    const woodPosU16 = read(Uint16Array, info.woodVerts * 3, 2);
    const woodNorI8 = read(Int8Array, info.woodVerts * 3, 1);
    const woodAOU8 = read(Uint8Array, info.woodVerts, 1);
    const woodHangU8 = read(Uint8Array, info.woodVerts * 4, 1);
    const woodSideU16 = read(Uint16Array, info.woodVerts, 2);
    const woodIdxU16 = read(Uint16Array, info.woodIndices, 2);

    const beam = read(Float32Array, info.beamLen, 4).slice();
    const protoCount = read(Uint8Array, info.protoCountLen, 1).slice();
    const protoLeaf = read(Float32Array, info.protoLeafLen, 4).slice();

    const shootPos = read(Uint16Array, info.shoots * 4, 2).slice();
    const shootAxis = read(Int8Array, info.shoots * 6, 1).slice();
    const shootMeta = read(Uint8Array, info.shoots * 4, 1).slice();
    const shootHang = read(Uint8Array, info.shoots * 3, 1).slice();
    const shootSide = read(Uint16Array, info.shoots, 2).slice();
    const shootChroma = read(Uint8Array, info.shoots * 3, 1).slice();

    // Unpack crisp trunk + roots + boughs + 2,400 twigs geometry with real Sway bone weights!
    const posF32 = new Float32Array(info.woodVerts * 3);
    const norF32 = new Float32Array(info.woodVerts * 3);
    const aoF32 = new Float32Array(info.woodVerts);
    const hangF32 = new Float32Array(info.woodVerts * 4);
    for (let i = 0; i < info.woodVerts; i++) {
      posF32[i * 3] = (woodPosU16[i * 3] / 65535) * 2.9 - 1.45;
      posF32[i * 3 + 1] = (woodPosU16[i * 3 + 1] / 65535) * 2.3 - 0.1;
      posF32[i * 3 + 2] = (woodPosU16[i * 3 + 2] / 65535) * 2.9 - 1.45;

      const nx = woodNorI8[i * 3] / 127;
      const ny = woodNorI8[i * 3 + 1] / 127;
      const nz = woodNorI8[i * 3 + 2] / 127;
      const nl = Math.hypot(nx, ny, nz) || 1;
      norF32[i * 3] = nx / nl;
      norF32[i * 3 + 1] = ny / nl;
      norF32[i * 3 + 2] = nz / nl;

      const rawAO = (woodAOU8[i] / 255) ** 1.35;
      aoF32[i] = 0.24 + 0.76 * Math.min(1, rawAO * 1.4);

      hangF32[i * 4] = woodHangU8[i * 4];              // boughIdx (255 = trunk)
      hangF32[i * 4 + 1] = woodHangU8[i * 4 + 1] / 255;// boughW
      hangF32[i * 4 + 2] = woodSideU16[i];             // sideIdx (65535 = none)
      hangF32[i * 4 + 3] = woodHangU8[i * 4 + 2] / 255;// sideW
    }

    const woodGeo = new THREE.BufferGeometry();
    woodGeo.setAttribute("position", new THREE.BufferAttribute(posF32, 3));
    woodGeo.setAttribute("normal", new THREE.BufferAttribute(norF32, 3));
    woodGeo.setAttribute("aWoodAO", new THREE.BufferAttribute(aoF32, 1));
    woodGeo.setAttribute("aWoodHang", new THREE.BufferAttribute(hangF32, 4));
    woodGeo.setIndex(new THREE.BufferAttribute(woodIdxU16.slice(), 1));
    woodGeo.computeBoundingSphere();
    woodGeo.userData.shared = true;
    woodGeo.userData.cached = true;

    const protoGeos = buildPrototypeGeometries(info.protos, protoCount, protoLeaf, info.twig);

    return {
      woodGeo,
      shoots: info.shoots,
      protos: info.protos,
      boughs: info.boughs,
      sides: info.sides,
      twig: info.twig,
      qmax: info.qmax,
      beam,
      protoCount,
      protoLeaf,
      shootPos,
      shootAxis,
      shootMeta,
      shootHang,
      shootSide,
      shootChroma,
      protoGeos,
    };
  })().catch((err) => {
    cachedV2Promise = null;
    console.error("[hero-oak] Failed to load hero-oak.bin:", err);
    throw err;
  });
  return cachedV2Promise;
}

/** Authentic weathered dark English oak bark material driven by real GPU Sway beam bending (`tb`, `tc`)! */
function createOakBarkMaterial(
  barkTex: THREE.Texture,
  sway: OakSway,
  snowAmt: number,
  isSakura: boolean,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.90,
    metalness: 0.0,
  });

  const tbSize = new THREE.Vector2(sway.nb, 4);
  const tcSize = new THREE.Vector2(64, Math.ceil(sway.ns / 64) * 2);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBarkTex = { value: barkTex };
    shader.uniforms.uSwayB = { value: sway.tb };
    shader.uniforms.uSwayC = { value: sway.tc };
    shader.uniforms.uSwayBSize = { value: tbSize };
    shader.uniforms.uSwayCSize = { value: tcSize };
    shader.uniforms.uLean = { value: sway.lean };
    shader.uniforms.uSnow = { value: snowAmt };
    shader.uniforms.uSakuraBark = { value: isSakura ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aWoodAO;
        attribute vec4 aWoodHang;
        uniform sampler2D uSwayB;
        uniform sampler2D uSwayC;
        uniform vec2 uSwayBSize;
        uniform vec2 uSwayCSize;
        uniform vec3 uLean;
        varying vec3 vObjPos;
        varying vec3 vObjNrm;
        varying float vWoodAO;
        vec3 oakRoll( vec3 v, vec3 w ) {
          vec3 q = cross( w, v );
          return v + q + cross( w, q ) * 0.5;
        }
        vec4 oakRead( sampler2D tex, vec2 sz, float cx, float cy ) {
          return texture2D( tex, ( vec2( cx, cy ) + 0.5 ) / sz );
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        vObjPos = position;
        vObjNrm = normal;
        vWoodAO = aWoodAO;
        vec3 woodBendPos = position;
        vec3 woodBendW = vec3( 0.0 );
        {
          float b = aWoodHang.x;
          float s = aWoodHang.y;
          float c = aWoodHang.z;
          float t = aWoodHang.w;
          if ( b < 254.0 ) {
            if ( c < 65000.0 ) {
              float cx = mod( c, 64.0 );
              float cy = floor( c / 64.0 ) * 2.0;
              vec3 cr = oakRead( uSwayC, uSwayCSize, cx, cy ).xyz;
              vec3 ck = oakRead( uSwayC, uSwayCSize, cx, cy + 1.0 ).xyz * ( t * ( 3.0 - t ) * 0.5 );
              woodBendPos = cr + oakRoll( woodBendPos - cr, ck );
              woodBendW += ck;
            }
            vec3 br = oakRead( uSwayB, uSwayBSize, b, 0.0 ).xyz;
            vec3 bk = oakRead( uSwayB, uSwayBSize, b, 1.0 ).xyz * ( s * ( 3.0 - s ) * 0.5 );
            vec3 bLean = oakRead( uSwayB, uSwayBSize, b, 2.0 ).xyz;
            vec3 bTwist = oakRead( uSwayB, uSwayBSize, b, 3.0 ).xyz;
            vec3 v = oakRoll( woodBendPos - br, bk );
            woodBendPos = br + v + bLean + cross( bTwist, v );
            woodBendW += bk + bTwist;
          } else {
            float g = ( woodBendPos.y * woodBendPos.y ) * 0.25;
            woodBendPos.x += uLean.x * g;
            woodBendPos.z += uLean.z * g;
          }
          objectNormal = normalize( objectNormal + cross( woodBendW, objectNormal ) );
        }`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed = woodBendPos;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uBarkTex;
        uniform float uSnow;
        uniform float uSakuraBark;
        varying vec3 vObjPos;
        varying vec3 vObjNrm;
        varying float vWoodAO;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          // Triplanar projection of @thebuggeddev's REAL furrowed oak bark (zero UV seam breaks!)
          vec3 nAbs = pow( abs( normalize( vObjNrm ) ), vec3( 4.0 ) );
          nAbs /= max( nAbs.x + nAbs.y + nAbs.z, 1e-4 );
          vec3 bX = texture2D( uBarkTex, vec2( vObjPos.z * 3.2, vObjPos.y * 1.9 ) ).rgb;
          vec3 bY = texture2D( uBarkTex, vec2( vObjPos.x * 3.2, vObjPos.z * 3.2 ) ).rgb;
          vec3 bZ = texture2D( uBarkTex, vec2( vObjPos.x * 3.2, vObjPos.y * 1.9 ) ).rgb;
          vec3 barkSample = bX * nAbs.x + bY * nAbs.y + bZ * nAbs.z;

          float h = barkSample.r;
          float bAO = barkSample.g;
          float plateId = barkSample.b;

          // Deep authentic weathered grey-brown English oak cork bark (matches @thebuggeddev reference!)
          vec3 valley = mix( vec3( 0.036, 0.028, 0.022 ), vec3( 0.042, 0.028, 0.030 ), uSakuraBark );
          vec3 ridge = mix(
            mix( vec3( 0.125, 0.110, 0.092 ), vec3( 0.255, 0.232, 0.198 ), clamp( h * 0.72 + plateId * 0.42, 0.0, 1.0 ) ),
            mix( vec3( 0.120, 0.082, 0.082 ), vec3( 0.210, 0.155, 0.150 ), clamp( h * 0.65 + plateId * 0.35, 0.0, 1.0 ) ),
            uSakuraBark
          );
          vec3 col = mix( valley, ridge, smoothstep( 0.12, 0.56, h * ( 0.42 + 0.58 * bAO ) ) );
          // Subtle mossy lichen near flared roots & lower bark crevices
          float moss = smoothstep( 0.48, 0.0, vObjPos.y ) * smoothstep( -0.1, 0.65, vObjNrm.y ) * ( 1.0 - uSnow );
          col = mix( col, col * vec3( 0.70, 0.90, 0.46 ) + vec3( 0.010, 0.024, 0.004 ), moss * 0.36 );
          col *= ( 0.38 + 0.66 * vWoodAO ) * ( 0.60 + 0.40 * bAO );
          if ( uSnow > 0.01 ) {
            float snowMask = smoothstep( 0.36, 0.78, normalize( vObjNrm ).y + ( h - 0.5 ) * 0.28 ) * uSnow;
            col = mix( col, vec3( 0.90, 0.94, 0.99 ), snowMask * 0.88 );
          }
          diffuseColor.rgb *= col;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `hero-oak-bark-v2-${snowAmt > 0 ? "snow" : "dry"}-${isSakura ? "sakura" : "oak"}`;
  return mat;
}

/** Resolves 1:1 authentic botanical leaf/blossom colors (upper face, underside, veins, backlit thru) per season or custom color! */
function leafPalette(season: HeroTreeSeason, color?: ColorName) {
  if (season === "sakura") {
    if (color && color !== "pink") {
      const t = toneFor(color, "soft", "rose");
      return {
        topDark: new THREE.Color(mix(t.base, "#1a1428", 0.22)),
        topLit: new THREE.Color(mix(t.edge, "#ffffff", 0.42)),
        bot: new THREE.Color(t.body),
        vein: new THREE.Color(mix(t.base, "#ffffff", 0.55)),
        thru: new THREE.Color(t.sheen),
        autumnMode: 0,
        useBlossoms: true,
      };
    }
    return {
      topDark: new THREE.Color("#d47496"),
      topLit: new THREE.Color("#fff0f6"),
      bot: new THREE.Color("#f7b2ca"),
      vein: new THREE.Color("#e886aa"),
      thru: new THREE.Color("#ff9ec0"),
      autumnMode: 0,
      useBlossoms: true,
    };
  }
  if (season === "autumn") {
    return {
      topDark: new THREE.Color("#7d2712"),
      topLit: new THREE.Color("#f2be2c"),
      bot: new THREE.Color("#c46e28"),
      vein: new THREE.Color("#d69838"),
      thru: new THREE.Color("#f58c1b"),
      autumnMode: 1,
      useBlossoms: false,
    };
  }
  if (season === "winter") {
    if (color && color !== "white") {
      const t = toneFor(color, "soft", "rose");
      return {
        topDark: new THREE.Color(mix(t.base, "#809ab8", 0.42)),
        topLit: new THREE.Color("#f5faff"),
        bot: new THREE.Color(mix(t.body, "#d2e4f8", 0.5)),
        vein: new THREE.Color("#ffffff"),
        thru: new THREE.Color(mix(t.edge, "#b8dcff", 0.5)),
        autumnMode: 0,
        useBlossoms: color === "pink" || color === "lavender" || color === "red",
      };
    }
    return {
      topDark: new THREE.Color("#889fb8"),
      topLit: new THREE.Color("#ffffff"),
      bot: new THREE.Color("#cddced"),
      vein: new THREE.Color("#e8f2fc"),
      thru: new THREE.Color("#b8d4f0"),
      autumnMode: 0,
      useBlossoms: false,
    };
  }
  if (season === "spring") {
    return {
      topDark: new THREE.Color("#2e6218"),
      topLit: new THREE.Color("#a8dc4a"),
      bot: new THREE.Color("#68a836"),
      vein: new THREE.Color("#b8e462"),
      thru: new THREE.Color("#9ce034"),
      autumnMode: 0,
      useBlossoms: false,
    };
  }
  if (season === "custom" && color) {
    const t = toneFor(color, "true", "rose");
    const isBlossom = color === "pink" || color === "white" || color === "lavender";
    return {
      topDark: new THREE.Color(mix(t.base, "#14121c", 0.28)),
      topLit: new THREE.Color(mix(t.edge, "#fffaf0", 0.34)),
      bot: new THREE.Color(t.body),
      vein: new THREE.Color(mix(t.edge, "#ffffff", 0.4)),
      thru: new THREE.Color(t.sheen),
      autumnMode: 0,
      useBlossoms: isBlossom,
    };
  }
  // Exact @thebuggeddev sunlit English Oak summer palette (deep forest shaded interior + crisp sunlit olive-green tips!)
  return {
    topDark: new THREE.Color("#16300c"),
    topLit: new THREE.Color("#7ba434"),
    bot: new THREE.Color("#4a6c2d"),
    vein: new THREE.Color("#90b248"),
    thru: new THREE.Color("#78b428"),
    autumnMode: 0,
    useBlossoms: false,
  };
}

/**
 * Custom shadow-map depth material for the instanced 3D oak leaves: transforms every leaf to its true canopy
 * world position (preventing 224k-quad origin overdraw / GPU TDR!) and alpha-cuts the lobed oak silhouette so
 * the meadow beneath receives @thebuggeddev's REAL dappled leaf-lacework shadow!
 */
function createOakLeafDepthMaterial(
  atlas: THREE.Texture,
  sway: OakSway,
  leafScale: number,
): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  const texSize = new THREE.Vector2(sway.shootTexW, sway.shootTexH);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafAtlas = { value: atlas };
    shader.uniforms.uTA = { value: sway.tA };
    shader.uniforms.uTZ = { value: sway.tZ };
    shader.uniforms.uTY = { value: sway.tY };
    shader.uniforms.uTexSize = { value: texSize };
    shader.uniforms.uLeafScale = { value: leafScale };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float iShootId;
        attribute vec3 aLeafFoot;
        attribute vec3 aLeafDir;
        attribute vec3 aLeafNrm;
        attribute vec4 aLeafMeta;
        uniform sampler2D uTA;
        uniform sampler2D uTZ;
        uniform sampler2D uTY;
        uniform vec2 uTexSize;
        uniform float uLeafScale;
        varying vec2 vDepthLeafUv;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float cx = mod( iShootId, uTexSize.x );
          float cy = floor( iShootId / uTexSize.x );
          vec2 cellUv = ( vec2( cx, cy ) + 0.5 ) / uTexSize;
          vec4 A = texture2D( uTA, cellUv );
          vec3 Z = normalize( texture2D( uTZ, cellUv ).xyz );
          vec3 Y = normalize( texture2D( uTY, cellUv ).xyz );
          vec3 X = normalize( cross( Y, Z ) );
          vec3 d = normalize( aLeafDir );
          vec3 n = normalize( aLeafNrm );
          vec3 s = normalize( cross( d, n ) );
          float L = aLeafMeta.x * uLeafScale;
          vec3 localLeaf = vec3( aLeafFoot.x, aLeafFoot.y, aLeafFoot.z * A.w )
            + ( d * position.x + s * position.y ) * L;
          transformed = A.xyz + X * localLeaf.x + Y * localLeaf.y + Z * localLeaf.z;
          float form = floor( aLeafMeta.w );
          float colF = mod( form, 3.0 );
          float rowF = 1.0 - floor( form / 3.0 );
          vDepthLeafUv = vec2( ( colF + clamp( uv.x, 0.004, 0.996 ) ) / 3.0, ( rowF + clamp( uv.y, 0.004, 0.996 ) ) / 2.0 );
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uLeafAtlas;
        varying vec2 vDepthLeafUv;`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if ( texture2D( uLeafAtlas, vDepthLeafUv ).a < 0.45 ) discard;`,
      );
  };
  mat.customProgramCacheKey = () => "hero-oak-leaf-depth-v2";
  return mat;
}

/**
 * 1:1 Individual-Leaf Instanced Material (renders ~224,400 REAL curved 3D lobed oak leaves driven by `OakSway`
 * textures `tA/tZ/tY/tD` + baked `light-2.json` canopy irradiance `tMeta` + `skin.json` 6-form leaf atlas!).
 */
function createOakLeafMaterial(
  atlas: THREE.Texture,
  sway: OakSway,
  tMeta: THREE.DataTexture,
  tChroma: THREE.DataTexture,
  pal: ReturnType<typeof leafPalette>,
  leafScale: number,
  wind: { value: number },
  sunset: boolean,
  night: boolean,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.56,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const texSize = new THREE.Vector2(sway.shootTexW, sway.shootTexH);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafAtlas = { value: atlas };
    shader.uniforms.uTA = { value: sway.tA };
    shader.uniforms.uTZ = { value: sway.tZ };
    shader.uniforms.uTY = { value: sway.tY };
    shader.uniforms.uTD = { value: sway.tD };
    shader.uniforms.uTMeta = { value: tMeta };
    shader.uniforms.uTChroma = { value: tChroma };
    shader.uniforms.uTexSize = { value: texSize };
    shader.uniforms.uWind = wind;
    shader.uniforms.uLeafScale = { value: leafScale };
    shader.uniforms.uTopDark = { value: pal.topDark };
    shader.uniforms.uTopLit = { value: pal.topLit };
    shader.uniforms.uBot = { value: pal.bot };
    shader.uniforms.uVein = { value: pal.vein };
    shader.uniforms.uThru = { value: pal.thru };
    shader.uniforms.uAutumn = { value: pal.autumnMode };
    shader.uniforms.uBacklit = { value: night ? 0.16 : sunset ? 0.48 : 0.34 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float iShootId;
        attribute vec3 aLeafFoot;
        attribute vec3 aLeafDir;
        attribute vec3 aLeafNrm;
        attribute vec4 aLeafMeta;
        uniform sampler2D uTA;
        uniform sampler2D uTZ;
        uniform sampler2D uTY;
        uniform sampler2D uTD;
        uniform sampler2D uTMeta;
        uniform sampler2D uTChroma;
        uniform vec2 uTexSize;
        uniform float uWind;
        uniform float uLeafScale;
        varying vec2 vLeafAtlasUv;
        varying vec4 vLeafInfo; // [ao, branchHue, leafRand, stir]
        varying vec3 vLeafChroma;

        float oakHash( float a, float b ) {
          return fract( sin( a * 12.9898 + b * 78.233 ) * 43758.5453 );
        }
        float oakBladeH( float x, float y, float b, float f, float t ) {
          float a = min( abs( y ), 0.5 );
          float w = sin( x * 8.5 + t * 6.2832 + ( y > 0.0 ? 1.7 : 0.0 ) );
          return b * x * x + f * a * ( 1.0 - 0.8 * a ) + w * a * 0.13;
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        vec3 leafWorldLocalPos;
        {
          float cx = mod( iShootId, uTexSize.x );
          float cy = floor( iShootId / uTexSize.x );
          vec2 cellUv = ( vec2( cx, cy ) + 0.5 ) / uTexSize;

          vec4 A = texture2D( uTA, cellUv );
          vec3 Z = normalize( texture2D( uTZ, cellUv ).xyz );
          vec3 Y = normalize( texture2D( uTY, cellUv ).xyz );
          vec3 X = normalize( cross( Y, Z ) );
          float stir = texture2D( uTD, cellUv ).w;
          vec4 metaT = texture2D( uTMeta, cellUv );
          vec3 chrT = texture2D( uTChroma, cellUv ).rgb;

          float form = floor( aLeafMeta.w );
          float tone = fract( aLeafMeta.w ) * 10.0;
          float k1 = oakHash( iShootId * 0.13, tone + 0.7 );
          float k2 = oakHash( tone + 3.1, iShootId * 0.27 );

          // Live breeze + interactive brush leaf flutter (ported from @thebuggeddev leaves.js!)
          float beat = 0.06 + stir * 0.55;
          float ph = uWind * ( 4.2 + k1 * 3.8 ) + k2 * 6.2832;
          float swing = sin( ph * 0.73 ) * beat * 0.42;
          float pitch = sin( ph ) * beat * 0.48;
          float roll = cos( ph * 1.21 ) * beat * 0.55;

          vec3 d0 = normalize( aLeafDir );
          vec3 n0 = normalize( aLeafNrm );
          vec3 s0 = normalize( cross( d0, n0 ) );
          vec3 d = normalize( d0 + s0 * swing + n0 * pitch );
          vec3 n1 = normalize( n0 - d * dot( n0, d ) );
          vec3 s1 = cross( d, n1 );
          vec3 n = n1 * cos( roll ) + s1 * sin( roll );
          vec3 s = cross( d, n );

          float L = aLeafMeta.x * uLeafScale;
          float px = position.x;
          float py = position.y;
          float pz = oakBladeH( px, py, aLeafMeta.y, aLeafMeta.z, fract( tone ) );

          vec3 localLeaf = vec3( aLeafFoot.x, aLeafFoot.y, aLeafFoot.z * A.w )
            + ( d * px + s * py + n * pz ) * L;

          leafWorldLocalPos = A.xyz + X * localLeaf.x + Y * localLeaf.y + Z * localLeaf.z;
          objectNormal = normalize( X * n.x + Y * n.y + Z * n.z );

          // Exact 3x2 cell UV into oak-leaf-6.png / sakura-petal-6.png
          float colF = mod( form, 3.0 );
          float rowF = 1.0 - floor( form / 3.0 ); // WebGL flipY=true puts row 0 at top (v=0.5..1.0)!
          vLeafAtlasUv = vec2( ( colF + clamp( uv.x, 0.004, 0.996 ) ) / 3.0, ( rowF + clamp( uv.y, 0.004, 0.996 ) ) / 2.0 );
          float aoTop = metaT.z;
          float aoBot = metaT.w;
          float aoMix = mix( aoBot, aoTop, 0.5 + 0.5 * clamp( objectNormal.y, -1.0, 1.0 ) );
          vLeafInfo = vec4( aoMix, metaT.y, k1, k2 );
          vLeafChroma = chrT;
        }`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed = leafWorldLocalPos;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uLeafAtlas;
        uniform vec3 uTopDark;
        uniform vec3 uTopLit;
        uniform vec3 uBot;
        uniform vec3 uVein;
        uniform vec3 uThru;
        uniform float uAutumn;
        uniform float uBacklit;
        varying vec2 vLeafAtlasUv;
        varying vec4 vLeafInfo;
        varying vec3 vLeafChroma;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec4 lTex = texture2D( uLeafAtlas, vLeafAtlasUv );
          if ( lTex.a < 0.45 ) discard;
          float bladeH = lTex.r;
          float vein = lTex.g;
          float edgeDist = lTex.b;

          float ao = vLeafInfo.x;
          float branchHue = vLeafInfo.y;
          float k1 = vLeafInfo.z;
          float k2 = vLeafInfo.w;

          vec3 topCol;
          if ( uAutumn > 0.5 ) {
            // Exact @thebuggeddev branch-by-branch autumn progression: green -> yellow -> amber -> russet!
            float age = clamp( branchHue * 0.56 + k1 * 0.48 + ( 1.0 - edgeDist ) * 0.18 - vein * 0.12, 0.0, 1.1 );
            vec3 a1 = mix( vec3( 0.11, 0.18, 0.03 ), vec3( 0.62, 0.50, 0.06 ), smoothstep( 0.08, 0.34, age ) );
            vec3 a2 = mix( a1, vec3( 0.78, 0.36, 0.05 ), smoothstep( 0.32, 0.58, age ) );
            vec3 a3 = mix( a2, vec3( 0.56, 0.15, 0.04 ), smoothstep( 0.58, 0.86, age ) );
            topCol = mix( a3, vec3( 0.28, 0.11, 0.04 ), smoothstep( 0.86, 1.10, age ) );
          } else {
            // Rich sunlit English oak / sakura / custom gradient with natural leaf-to-leaf warmth & tint!
            float grad = clamp( k1 * 0.52 + branchHue * 0.32 + ao * 0.30, 0.0, 1.0 );
            topCol = mix( uTopDark, uTopLit, grad );
            vec3 tint = mix( vec3( 1.14, 1.04, 0.84 ), vec3( 0.84, 0.94, 1.08 ), k2 );
            topCol *= tint;
          }

          vec3 leafCol = gl_FrontFacing ? topCol : mix( uBot, topCol, 0.45 );
          // Crisp raised oak veins from skin.json!
          leafCol = mix( leafCol, uVein, vein * 0.52 );
          // Subtle blade surface relief & real pre-baked light-2.json canopy self-shadowing AO + bounce chroma!
          leafCol *= ( 0.84 + 0.30 * bladeH );
          float canopyShade = 0.22 + 0.96 * pow( clamp( ao, 0.0, 1.0 ), 0.92 );
          leafCol *= canopyShade * mix( vec3( 1.0 ), vLeafChroma * 1.45, 0.35 );
          diffuseColor.rgb *= leafCol;
        }`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        {
          // Translucent sunlit leaf glow (backlit chlorophyll / pink blossom radiance!)
          float lumaD = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
          reflectedLight.directDiffuse += uThru * diffuseColor.rgb * uBacklit * ( 0.30 + 0.70 * smoothstep( 0.04, 0.55, lumaD ) );
        }`,
      );
  };
  mat.customProgramCacheKey = () => `hero-oak-leaf-v2-${pal.autumnMode}-${sunset ? "sun" : night ? "night" : "day"}`;
  return mat;
}

/**
 * Builds the 1:1 Realistic 3D Oak Tree centerpiece (@thebuggeddev) with ~224,400 real individual 3D leaves,
 * real 44+587 beam sway physics, live pointer brush interaction, and full seasonal/color theming!
 */
export function buildHeroOakTree(options: HeroOakOptions): HeroOakHandle {
  const group = new THREE.Group();
  group.name = "HeroOakTree";
  const wind = options.wind ?? { value: 0 };
  const targetHeight = options.height ?? 6.6; // Monumental 6x-10x taller than meadow flowers & characters!
  const scaleFactor = targetHeight / 2.02;
  const pal = leafPalette(options.season, options.color);
  const useBlossoms = options.blossoms ?? pal.useBlossoms;
  const snowAmt = options.season === "winter" ? 0.95 : options.snow ? 0.65 : 0.0;
  const isSakura = options.season === "sakura" || useBlossoms;
  const rnd = random((options.seed ?? 1888) + 9021);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const borrowedInstGeos: THREE.InstancedBufferGeometry[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const accessoryUpdaters: ((timeSec: number) => void)[] = [];
  let decor: OakDecorResult | null = null;
  let pendingCarvedText: string | undefined = options.carvedText;
  let sway: OakSway | null = null;
  let treeRoot: THREE.Group | null = null;
  let lastTime = -1;
  let disposed = false;

  // Interactive loose leaves/petals pool (ambient drift for sakura/autumn + bursts from brushed branches in ALL seasons!)
  const POOL = options.lite ? 60 : 120;
  let looseMesh: THREE.InstancedMesh | null = null;
  const looseState: { x: number; y: number; z: number; vx: number; vy: number; vz: number; ph: number; sz: number; life: number; ambient: boolean }[] = [];
  const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), le = new THREE.Euler(), lp = new THREE.Vector3(), ls = new THREE.Vector3();
  const invWorld = new THREE.Matrix4();
  const invRot = new THREE.Matrix3();
  const locO = new THREE.Vector3(), locD = new THREE.Vector3(), locP = new THREE.Vector3();

  const spawnBurstLeaves = (localPos: THREE.Vector3, count: number) => {
    let spawned = 0;
    for (let i = 0; i < looseState.length && spawned < count; i++) {
      const s = looseState[i];
      if (!s.ambient && s.life <= 0) {
        s.x = (localPos.x + (rnd() - 0.5) * 0.24) * scaleFactor;
        s.y = (localPos.y + (rnd() - 0.5) * 0.16) * scaleFactor;
        s.z = (localPos.z + (rnd() - 0.5) * 0.24) * scaleFactor;
        s.vx = (rnd() - 0.5) * 0.45;
        s.vy = -0.25 - rnd() * 0.35;
        s.vz = (rnd() - 0.5) * 0.45;
        s.ph = rnd() * Math.PI * 2;
        s.sz = 0.75 + rnd() * 0.65;
        s.life = 1.0;
        spawned++;
      }
    }
  };

  const ready = loadHeroOakData().then((data) => {
    if (disposed) return;
    const tex = getTextures();

    const root = new THREE.Group();
    root.scale.setScalar(scaleFactor);
    // Keep exposed flared oak roots clearly visible gripping the meadow ground (matching @thebuggeddev reference!)
    root.position.y = 0.032 * scaleFactor;
    treeRoot = root;

    // Select active shoot budget: full 22,000 (~224,400 real leaves!) on solo desktop, smartly balanced when stacked
    // with aurora/characters/fields (compensating leaf scale keeps the EXACT same lush silhouette with ~35-45% less GPU load!).
    const activeShoots = options.season === "winter"
      ? (options.lite ? (options.heavyScene ? 1400 : 1800) : (options.heavyScene ? 2400 : 3200))
      : options.lite
        ? (options.heavyScene ? 6400 : 9200)
        : Math.min(options.heavyScene ? 14500 : 21000, data.shoots);

    const oakSway = new OakSway(data, activeShoots, {
      idleStride: options.lite ? 4 : (options.heavyScene ? 4 : 3),
    });
    sway = oakSway;

    // Upload static per-shoot meta (branchHue, aoTop, aoBot) & light-2 indirect chroma textures once!
    const tw = oakSway.shootTexW;
    const th = oakSway.shootTexH;
    const metaBuf = new Uint8Array(tw * th * 4);
    const chrBuf = new Uint8Array(tw * th * 4);
    for (let i = 0; i < activeShoots; i++) {
      metaBuf[i * 4]     = data.shootMeta[i * 4];
      metaBuf[i * 4 + 1] = data.shootMeta[i * 4 + 1];
      metaBuf[i * 4 + 2] = data.shootMeta[i * 4 + 2];
      metaBuf[i * 4 + 3] = data.shootMeta[i * 4 + 3];
      chrBuf[i * 4]      = data.shootChroma[i * 3];
      chrBuf[i * 4 + 1]  = data.shootChroma[i * 3 + 1];
      chrBuf[i * 4 + 2]  = data.shootChroma[i * 3 + 2];
      chrBuf[i * 4 + 3]  = 255;
    }
    const tMeta = new THREE.DataTexture(metaBuf, tw, th, THREE.RGBAFormat, THREE.UnsignedByteType);
    tMeta.magFilter = tMeta.minFilter = THREE.NearestFilter;
    tMeta.generateMipmaps = false;
    tMeta.needsUpdate = true;
    const tChroma = new THREE.DataTexture(chrBuf, tw, th, THREE.RGBAFormat, THREE.UnsignedByteType);
    tChroma.magFilter = tChroma.minFilter = THREE.NearestFilter;
    tChroma.generateMipmaps = false;
    tChroma.needsUpdate = true;
    ownedTextures.push(tMeta, tChroma);

    // 1. REAL Sculpted Oak Trunk, Flared Roots, Major Boughs & 2,400 Outer Branches (1 draw call + real Sway GPU bending!)
    const barkMat = createOakBarkMaterial(tex.bark, oakSway, snowAmt, isSakura);
    ownedMaterials.push(barkMat);
    const woodMesh = new THREE.Mesh(data.woodGeo, barkMat);
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    woodMesh.frustumCulled = false;
    woodMesh.userData.noAO = true;
    root.add(woodMesh);

    // 2. REAL Individual 3D Leaves across all 30 Botanical Shoot Prototypes (~224,400 real leaves on solo desktop!)
    // Slightly fuller leaf scale when lite/stacked so every silhouette stays identically lush & airy!
    const denseBoost = options.heavyScene ? 1.13 : 1.0;
    const leafScale = (useBlossoms ? 1.45 : 1.12) * (options.lite ? 1.24 : 1.0) * denseBoost;
    const leafAtlas = useBlossoms ? tex.sakura6 : tex.oakLeaf6;
    const leafMat = createOakLeafMaterial(
      leafAtlas,
      oakSway,
      tMeta,
      tChroma,
      pal,
      leafScale,
      wind,
      Boolean(options.sunset),
      Boolean(options.night),
    );
    const leafDepthMat = createOakLeafDepthMaterial(leafAtlas, oakSway, leafScale);
    ownedMaterials.push(leafMat, leafDepthMat);

    // Bucket active shoots by their exact prototype ID (0..29)
    const buckets: number[][] = Array.from({ length: data.protos }, () => []);
    for (let i = 0; i < activeShoots; i++) {
      const pId = data.shootMeta[i * 4];
      if (pId < data.protos) buckets[pId].push(i);
    }

    for (let k = 0; k < data.protos; k++) {
      const list = buckets[k];
      if (!list.length) continue;
      const src = data.protoGeos[k];
      const ig = new THREE.InstancedBufferGeometry();
      ig.index = src.index;
      for (const attr in src.attributes) ig.setAttribute(attr, src.attributes[attr]);
      ig.setAttribute("iShootId", new THREE.InstancedBufferAttribute(new Float32Array(list), 1));
      ig.instanceCount = list.length;
      ig.userData.cached = true; // disposed manually via borrowedInstGeos so shared proto VBOs stay alive!
      borrowedInstGeos.push(ig);

      const mesh = new THREE.Mesh(ig, leafMat);
      // Every 4th prototype (~50k spread-out leaves across the entire crown) casts real alpha-cut dappled shadows onto
      // the meadow — identical lacework shade with 50% lower shadow-pass GPU cost (0 alpha-cut shadow cost on mobile)!
      mesh.castShadow = !options.lite && (k % 4 === 0);
      mesh.customDepthMaterial = leafDepthMat;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.noAO = true;
      mesh.userData.noFrame = true; // CPU vertex coords are unit quads before GPU sway displacement!
      root.add(mesh);
    }

    // 3. Interactive Loose Leaves / Drifting Petals Pool (ambient drift in sakura/autumn + bursts on canopy brush!)
    const pGeo = new THREE.PlaneGeometry(0.055, 0.042);
    ownedGeometries.push(pGeo);
    const pMat = new THREE.MeshStandardMaterial({
      color: options.season === "sakura" ? "#ffd2e2" : options.season === "autumn" ? "#f09c2b" : options.season === "winter" ? "#e8f2ff" : "#7ca438",
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    ownedMaterials.push(pMat);
    looseMesh = new THREE.InstancedMesh(pGeo, pMat, POOL);
    looseMesh.frustumCulled = false;
    looseMesh.userData.noAO = true;

    const ambientCount = options.season === "sakura" || options.season === "autumn" ? Math.floor(POOL * 0.65) : 0;
    const pc = new THREE.Color();
    for (let i = 0; i < POOL; i++) {
      const amb = i < ambientCount;
      const a = rnd() * Math.PI * 2;
      const rad = (0.35 + rnd() * 1.12) * scaleFactor;
      looseState.push({
        x: Math.cos(a) * rad,
        y: amb ? (0.25 + rnd() * 1.55) * scaleFactor : -99,
        z: Math.sin(a) * rad,
        vx: (rnd() - 0.5) * 0.25,
        vy: -(0.22 + rnd() * 0.28),
        vz: (rnd() - 0.5) * 0.25,
        ph: rnd() * Math.PI * 2,
        sz: amb ? 0.75 + rnd() * 0.65 : 0.001,
        life: amb ? 1 : 0,
        ambient: amb,
      });
      if (options.season === "sakura") pc.set(rnd() < 0.45 ? "#fff0f6" : "#f9b4cc");
      else if (options.season === "autumn") pc.set(rnd() < 0.33 ? "#f2be2c" : rnd() < 0.66 ? "#de6a1a" : "#b8361c");
      else if (options.season === "winter") pc.set(rnd() < 0.5 ? "#ffffff" : "#cfe2f5");
      else pc.copy(pal.topLit).lerp(pal.topDark, rnd() * 0.5);
      looseMesh.setColorAt(i, pc);
      lm.makeScale(0.0001, 0.0001, 0.0001);
      looseMesh.setMatrixAt(i, lm);
    }
    if (looseMesh.instanceColor) looseMesh.instanceColor.needsUpdate = true;
    looseMesh.instanceMatrix.needsUpdate = true;
    group.add(looseMesh);

    // 4. Optional Batched Tree Accessories (real branch anchors from OakSway, ~2-4 draw calls each, 0 shadow passes!)
    const boughPts: THREE.Vector3[] = [];
    for (let i = 0; i < oakSway.n; i++) {
      const rx = oakSway.root[i * 3], ry = oakSway.root[i * 3 + 1], rz = oakSway.root[i * 3 + 2];
      const tx = oakSway.tip[i * 3], ty = oakSway.tip[i * 3 + 1], tz = oakSway.tip[i * 3 + 2];
      for (const f of [0.42, 0.72]) {
        const px = (rx + (tx - rx) * f) * scaleFactor;
        const py = (ry + (ty - ry) * f + 0.032) * scaleFactor;
        const pz = (rz + (tz - rz) * f) * scaleFactor;
        const rad = Math.hypot(px, pz);
        if (py >= targetHeight * 0.34 && py <= targetHeight * 0.66 && rad >= 0.95 && rad <= 2.95) {
          boughPts.push(new THREE.Vector3(px, py, pz));
        }
      }
    }
    const pickSpacedBoughs = (want: number, minDist: number, frontBias: boolean): THREE.Vector3[] => {
      const cands = boughPts
        .filter((p) => !frontBias || p.z > -0.85)
        .sort((a, b) => (frontBias ? (b.z - a.z) * 0.6 + (a.y - b.y) * 0.4 : a.y - b.y));
      const picked: THREE.Vector3[] = [];
      for (let pass = 0; pass < 2 && picked.length < want; pass++) {
        const md = pass === 0 ? minDist : minDist * 0.58;
        // Spread around azimuth buckets so lanterns/lights balance left, center, and right of the crown!
        for (let k = 0; k < want * 3 && picked.length < want; k++) {
          const idx = (k * 17 + Math.floor(rnd() * 7)) % Math.max(1, cands.length);
          const p = cands[idx];
          if (!p) break;
          if (picked.every((q) => q.distanceTo(p) >= md)) picked.push(p.clone());
        }
      }
      // Safe deterministic fallback on lower skirt if needed
      while (picked.length < want) {
        const a = (picked.length / Math.max(1, want)) * Math.PI * (frontBias ? 1.35 : 2) - (frontBias ? Math.PI * 0.675 : 0);
        const rad = 1.45 + (picked.length % 3) * 0.48;
        picked.push(new THREE.Vector3(Math.sin(a) * rad, targetHeight * (0.40 + (picked.length % 3) * 0.06), Math.cos(a) * rad));
      }
      return picked;
    };

    if (options.hangingLanterns) {
      const count = options.lite ? 9 : 14;
      const anchors = pickSpacedBoughs(count, 0.85, false);
      const cordGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 4);
      const capGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.045, 8);
      const bodyGeo = new THREE.SphereGeometry(0.115, 12, 10);
      bodyGeo.scale(0.88, 1.32, 0.88);
      ownedGeometries.push(cordGeo, capGeo, bodyGeo);

      const cordMat = new THREE.MeshStandardMaterial({ color: "#2b2119", roughness: 0.92 });
      const capMat = new THREE.MeshStandardMaterial({ color: "#3d2b1f", roughness: 0.48, metalness: 0.55 });
      const bodyMat = new THREE.MeshStandardMaterial({
        color: "#ffe7bd",
        emissive: new THREE.Color("#ff9b30"),
        emissiveIntensity: options.night ? 2.15 : options.sunset ? 1.55 : 1.15,
        roughness: 0.58,
      });
      ownedMaterials.push(cordMat, capMat, bodyMat);

      const cordMesh = new THREE.InstancedMesh(cordGeo, cordMat, count);
      const capMesh = new THREE.InstancedMesh(capGeo, capMat, count * 2);
      const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
      for (const m of [cordMesh, capMesh, bodyMesh]) {
        m.frustumCulled = false;
        m.userData.noAO = true;
        m.userData.noFrame = true;
      }

      const haloPositions = new Float32Array(count * 3);
      const haloGeo = new THREE.BufferGeometry();
      haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPositions, 3));
      const haloTex = softDisc("rgba(255,214,132,0.92)", "rgba(255,148,48,0)");
      ownedGeometries.push(haloGeo);
      ownedTextures.push(haloTex);
      const haloMat = new THREE.PointsMaterial({
        map: haloTex,
        size: options.night ? 1.35 : options.sunset ? 1.0 : 0.72,
        transparent: true,
        opacity: options.night ? 0.78 : options.sunset ? 0.55 : 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      ownedMaterials.push(haloMat);
      const haloPts = new THREE.Points(haloGeo, haloMat);
      haloPts.frustumCulled = false;
      haloPts.userData.noAO = true;
      haloPts.userData.noFrame = true;

      const warmTint = new THREE.Color();
      const lItems = anchors.map((anc, i) => {
        const drop = 0.42 + ((i * 37) % 10) * 0.068;
        warmTint.set(i % 3 === 0 ? "#fff1cc" : i % 3 === 1 ? "#ffd591" : "#ffbe73");
        bodyMesh.setColorAt(i, warmTint);
        return { anc, drop, phase: rnd() * Math.PI * 2, sc: 0.88 + rnd() * 0.28 };
      });
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

      const canopyGlow = new THREE.PointLight("#ffad4e", options.night ? 4.2 : options.sunset ? 2.4 : 1.1, 10, 1.8);
      canopyGlow.position.set(0, targetHeight * 0.36, 0.65);
      canopyGlow.castShadow = false;
      group.add(cordMesh, capMesh, bodyMesh, haloPts, canopyGlow);

      accessoryUpdaters.push((t) => {
        for (let i = 0; i < lItems.length; i++) {
          const it = lItems[i];
          const swX = Math.sin(t * 1.15 + it.phase) * 0.065;
          const swZ = Math.cos(t * 0.92 + it.phase * 1.3) * 0.048;
          const bx = it.anc.x + Math.sin(swX) * it.drop;
          const by = it.anc.y - Math.cos(swX) * it.drop;
          const bz = it.anc.z + Math.sin(swZ) * it.drop;

          lp.set((it.anc.x + bx) * 0.5, (it.anc.y + by) * 0.5, (it.anc.z + bz) * 0.5);
          lq.setFromEuler(le.set(swZ, 0, -swX));
          ls.set(1, it.drop, 1);
          cordMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

          lp.set(bx, by - 0.14 * it.sc, bz);
          lq.setFromEuler(le.set(swZ * 0.8, t * 0.18 + it.phase, -swX * 0.8));
          ls.setScalar(it.sc);
          bodyMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

          // Top & bottom bronze caps
          lp.set(bx, by - 0.005 * it.sc, bz);
          ls.setScalar(it.sc);
          capMesh.setMatrixAt(i * 2, lm.compose(lp, lq, ls));
          lp.set(bx, by - 0.28 * it.sc, bz);
          ls.set(it.sc * 0.82, it.sc * 0.82, it.sc * 0.82);
          capMesh.setMatrixAt(i * 2 + 1, lm.compose(lp, lq, ls));

          haloPositions[i * 3] = bx;
          haloPositions[i * 3 + 1] = by - 0.14 * it.sc;
          haloPositions[i * 3 + 2] = bz;
        }
        cordMesh.instanceMatrix.needsUpdate = true;
        capMesh.instanceMatrix.needsUpdate = true;
        bodyMesh.instanceMatrix.needsUpdate = true;
        haloGeo.attributes.position.needsUpdate = true;
        canopyGlow.intensity = (options.night ? 4.0 : options.sunset ? 2.2 : 1.0) * (0.94 + 0.06 * Math.sin(t * 2.3));
      });
    }

    if (options.fairyLights) {
      const nodes = pickSpacedBoughs(14, 0.82, true)
        .sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
      const wirePts: number[] = [];
      const bulbPos: THREE.Vector3[] = [];
      const perSpan = options.lite ? 6 : 9;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const b = nodes[(i + 1) % nodes.length];
        if (a.distanceTo(b) > 3.6) continue;
        const sag = 0.26 + (i % 3) * 0.12;
        let prev = a.clone();
        for (let s = 1; s <= perSpan; s++) {
          const u = s / perSpan;
          const p = new THREE.Vector3().lerpVectors(a, b, u);
          p.y -= Math.sin(u * Math.PI) * sag;
          wirePts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
          if (s < perSpan) bulbPos.push(p.clone());
          prev = p;
        }
      }
      if (bulbPos.length) {
        const wireGeo = new THREE.BufferGeometry();
        wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wirePts, 3));
        const wireMat = new THREE.LineBasicMaterial({ color: "#2d241c", transparent: true, opacity: 0.72 });
        ownedGeometries.push(wireGeo);
        ownedMaterials.push(wireMat);
        const wireLines = new THREE.LineSegments(wireGeo, wireMat);
        wireLines.userData.noAO = true;
        wireLines.userData.noFrame = true;

        const bulbGeo = new THREE.IcosahedronGeometry(0.028, 0);
        const bulbMat = new THREE.MeshBasicMaterial({ color: "#fff2c6" });
        ownedGeometries.push(bulbGeo);
        ownedMaterials.push(bulbMat);
        const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPos.length);
        bulbMesh.frustumCulled = false;
        bulbMesh.userData.noAO = true;
        bulbMesh.userData.noFrame = true;

        const glowArr = new Float32Array(bulbPos.length * 3);
        const glowCol = new Float32Array(bulbPos.length * 3);
        const glowGeo = new THREE.BufferGeometry();
        glowGeo.setAttribute("position", new THREE.BufferAttribute(glowArr, 3));
        glowGeo.setAttribute("color", new THREE.BufferAttribute(glowCol, 3));
        const glowTex = softDisc("rgba(255,236,176,0.95)", "rgba(255,176,72,0)");
        ownedGeometries.push(glowGeo);
        ownedTextures.push(glowTex);
        const glowMat = new THREE.PointsMaterial({
          map: glowTex,
          size: options.night ? 0.72 : options.sunset ? 0.56 : 0.42,
          transparent: true,
          opacity: options.night ? 0.96 : options.sunset ? 0.82 : 0.62,
          vertexColors: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        ownedMaterials.push(glowMat);
        const glowPts = new THREE.Points(glowGeo, glowMat);
        glowPts.frustumCulled = false;
        glowPts.userData.noAO = true;
        glowPts.userData.noFrame = true;

        const phases = bulbPos.map(() => rnd() * Math.PI * 2);
        for (let i = 0; i < bulbPos.length; i++) {
          const p = bulbPos[i];
          lp.copy(p);
          lq.identity();
          ls.setScalar(1);
          bulbMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
          glowArr[i * 3] = p.x;
          glowArr[i * 3 + 1] = p.y;
          glowArr[i * 3 + 2] = p.z;
        }
        bulbMesh.instanceMatrix.needsUpdate = true;

        const fairyFill = !options.hangingLanterns
          ? new THREE.PointLight("#ffd082", options.night ? 3.0 : options.sunset ? 1.6 : 0.7, 9, 2)
          : null;
        if (fairyFill) {
          fairyFill.position.set(0, targetHeight * 0.40, 0.85);
          fairyFill.castShadow = false;
          group.add(fairyFill);
        }
        group.add(wireLines, bulbMesh, glowPts);

        accessoryUpdaters.push((t) => {
          for (let i = 0; i < bulbPos.length; i++) {
            const tw = 0.68 + 0.32 * Math.sin(t * 2.6 + phases[i]);
            glowCol[i * 3] = tw;
            glowCol[i * 3 + 1] = tw * 0.86;
            glowCol[i * 3 + 2] = tw * 0.55;
          }
          glowGeo.attributes.color.needsUpdate = true;
        });
      }
    }

    if (options.torches) {
      const tCount = options.lite ? 4 : 6;
      const tSpots = Array.from({ length: tCount }, (_, i) => {
        const u = (i / (tCount - 1)) * 2 - 1; // -1..1 arc facing the front & sides of the meadow
        const ang = u * 1.38;
        const rad = 2.65 + (i % 2) * 0.55;
        return { x: Math.sin(ang) * rad, z: Math.cos(ang) * rad + 0.25, h: 1.28 + (i % 2) * 0.14, phase: rnd() * Math.PI * 2 };
      });
      const poleGeo = new THREE.CylinderGeometry(0.032, 0.044, 1, 7);
      const cupGeo = new THREE.CylinderGeometry(0.095, 0.052, 0.16, 8);
      const outerFlameGeo = new THREE.ConeGeometry(0.092, 0.32, 8);
      outerFlameGeo.translate(0, 0.15, 0);
      const innerFlameGeo = new THREE.ConeGeometry(0.048, 0.19, 7);
      innerFlameGeo.translate(0, 0.09, 0);
      ownedGeometries.push(poleGeo, cupGeo, outerFlameGeo, innerFlameGeo);

      const poleMat = new THREE.MeshStandardMaterial({ color: "#3b2719", roughness: 0.9 });
      const cupMat = new THREE.MeshStandardMaterial({ color: "#272320", roughness: 0.52, metalness: 0.72 });
      const outerFlameMat = new THREE.MeshBasicMaterial({ color: "#ff741a", transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
      const innerFlameMat = new THREE.MeshBasicMaterial({ color: "#fff2a8", transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false });
      ownedMaterials.push(poleMat, cupMat, outerFlameMat, innerFlameMat);

      const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, tCount);
      const cupMesh = new THREE.InstancedMesh(cupGeo, cupMat, tCount);
      const outerFlameMesh = new THREE.InstancedMesh(outerFlameGeo, outerFlameMat, tCount);
      const innerFlameMesh = new THREE.InstancedMesh(innerFlameGeo, innerFlameMat, tCount);
      for (const m of [poleMesh, cupMesh, outerFlameMesh, innerFlameMesh]) {
        m.frustumCulled = false;
        m.userData.noAO = true;
        m.userData.noFrame = true;
      }
      for (let i = 0; i < tCount; i++) {
        const s = tSpots[i];
        lp.set(s.x, s.h * 0.5, s.z);
        lq.identity();
        ls.set(1, s.h, 1);
        poleMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
        lp.set(s.x, s.h + 0.05, s.z);
        ls.setScalar(1);
        cupMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
      }
      poleMesh.instanceMatrix.needsUpdate = true;
      cupMesh.instanceMatrix.needsUpdate = true;

      // Rising warm flame embers + soft flame glow sprites (1 batched Points draw call!)
      const sparkCount = tCount * 6;
      const sparkPos = new Float32Array(sparkCount * 3);
      const sparkGeo = new THREE.BufferGeometry();
      sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
      const sparkTex = softDisc("rgba(255,208,110,0.95)", "rgba(255,96,24,0)");
      ownedGeometries.push(sparkGeo);
      ownedTextures.push(sparkTex);
      const sparkMat = new THREE.PointsMaterial({
        map: sparkTex,
        size: options.night ? 0.52 : 0.36,
        transparent: true,
        opacity: options.night ? 0.85 : 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      ownedMaterials.push(sparkMat);
      const sparkPts = new THREE.Points(sparkGeo, sparkMat);
      sparkPts.frustumCulled = false;
      sparkPts.userData.noAO = true;
      sparkPts.userData.noFrame = true;

      const torchLight = new THREE.PointLight("#ff8b30", options.night ? 4.4 : options.sunset ? 2.2 : 1.0, 11, 1.8);
      torchLight.position.set(0, 1.75, 2.2);
      torchLight.castShadow = false;
      group.add(poleMesh, cupMesh, outerFlameMesh, innerFlameMesh, sparkPts, torchLight);

      accessoryUpdaters.push((t) => {
        for (let i = 0; i < tCount; i++) {
          const s = tSpots[i];
          const flick = 0.86 + 0.22 * Math.sin(t * 11.5 + s.phase) + 0.12 * Math.cos(t * 17.3 + s.phase * 2.1);
          const leanX = Math.sin(t * 6.5 + s.phase) * 0.14;
          const leanZ = Math.cos(t * 5.2 + s.phase) * 0.12;
          lp.set(s.x, s.h + 0.10, s.z);
          lq.setFromEuler(le.set(leanZ, t * 2.0 + s.phase, leanX));
          ls.set(0.92 + 0.12 * flick, flick, 0.92 + 0.12 * flick);
          outerFlameMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
          ls.set(0.88 + 0.1 * flick, flick * 0.95, 0.88 + 0.1 * flick);
          innerFlameMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

          for (let j = 0; j < 6; j++) {
            const idx = i * 6 + j;
            if (j === 0) {
              // Anchor soft flame halo right on the fire tip
              sparkPos[idx * 3] = s.x;
              sparkPos[idx * 3 + 1] = s.h + 0.24;
              sparkPos[idx * 3 + 2] = s.z;
            } else {
              const life = (t * (0.45 + j * 0.08) + s.phase + j * 0.31) % 1;
              sparkPos[idx * 3] = s.x + Math.sin(t * 3.1 + idx) * 0.14 * life;
              sparkPos[idx * 3 + 1] = s.h + 0.22 + life * 0.85;
              sparkPos[idx * 3 + 2] = s.z + Math.cos(t * 2.7 + idx) * 0.14 * life;
            }
          }
        }
        outerFlameMesh.instanceMatrix.needsUpdate = true;
        innerFlameMesh.instanceMatrix.needsUpdate = true;
        sparkGeo.attributes.position.needsUpdate = true;
        torchLight.intensity = (options.night ? 4.2 : options.sunset ? 2.1 : 0.9) * (0.90 + 0.10 * Math.sin(t * 9.2));
      });
    }

    // 5. Optional Modular Hanging & Under-Tree Romantic Decor (swing, carved initials, ribbons, wisteria, chimes, jars, picnic, campfire, stone path, sunbeams!)
    const hasDecor = Boolean(
      options.swing || options.carvedHeart || options.wishRibbons || options.wisteria
      || options.windChimes || options.fireflyJars || options.picnic || options.campfire
      || options.stonePath || options.sunbeams,
    );
    if (hasDecor) {
      decor = buildHeroOakDecor({
        targetHeight,
        scaleFactor,
        lite: Boolean(options.lite),
        night: Boolean(options.night),
        sunset: Boolean(options.sunset),
        sakura: isSakura,
        seed: options.seed ?? 1888,
        accentHex: options.accentHex ?? (isSakura ? "#f08fb3" : "#d96b7c"),
        swing: options.swing,
        carvedHeart: options.carvedHeart,
        carvedText: pendingCarvedText,
        wishRibbons: options.wishRibbons,
        wisteria: options.wisteria,
        windChimes: options.windChimes,
        fireflyJars: options.fireflyJars,
        picnic: options.picnic,
        campfire: options.campfire,
        stonePath: options.stonePath,
        sunbeams: options.sunbeams,
      }, pickSpacedBoughs);
      group.add(decor.group);
    }

    group.add(root);
  });

  return {
    group,
    ready,
    getPhotoAnchors(count: number): TreePhotoAnchor[] {
      // Deterministic, well-spaced front-hemisphere lower bough hang points beneath the oak skirt
      // so Polaroids dangle naturally on twine cords at clear eye-level (y ≈ 1.45..2.35), never clipping the trunk!
      const n = Math.max(1, Math.min(24, count));
      const anchors: TreePhotoAnchor[] = [];
      const rowCap = n <= 6 ? n : Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        const row = i < rowCap ? 0 : 1;
        const idxInRow = row === 0 ? i : i - rowCap;
        const inRow = row === 0 ? rowCap : n - rowCap;
        const u = inRow === 1 ? 0 : (idxInRow / (inRow - 1)) * 2 - 1; // -1..1 left-to-right arc
        // Keep central trunk corridor gently framed by pushing the inner curve forward onto the front boughs!
        const ang = u * (row === 0 ? 1.12 : 0.96);
        const rad = row === 0 ? 2.15 + Math.abs(u) * 0.48 : 1.55 + Math.abs(u) * 0.35;
        const x = Math.sin(ang) * rad;
        const z = Math.cos(ang) * rad * 0.82;
        const y = targetHeight * (row === 0 ? 0.405 + (1 - Math.abs(u)) * 0.035 : 0.485 + (1 - Math.abs(u)) * 0.03);
        const drop = row === 0 ? 0.56 + ((i * 19) % 5) * 0.095 : 0.42 + ((i * 13) % 4) * 0.075;
        anchors.push({ x, y, z, drop, yaw: -ang * 0.42 });
      }
      return anchors;
    },
    brushWorld(worldOrigin, worldDir, worldPush, force, wide = 0.22) {
      if (!sway || !treeRoot) return false;
      treeRoot.updateMatrixWorld(true);
      invWorld.copy(treeRoot.matrixWorld).invert();
      invRot.setFromMatrix4(invWorld);
      locO.copy(worldOrigin).applyMatrix4(invWorld);
      locD.copy(worldDir).applyMatrix3(invRot).normalize();
      locP.copy(worldPush).applyMatrix3(invRot).normalize();
      const hit = sway.brush(locO, locD, locP, force, wide);
      if (hit) {
        // Strong tap/shake releases a cinematic shower of drifting leaves/petals across the meadow!
        spawnBurstLeaves(hit, force > 1.0 ? 28 : 8);
        return true;
      }
      return false;
    },
    tapSwing(ray: THREE.Raycaster) {
      if (!decor || !decor.swingHits.length) return false;
      const hits = ray.intersectObjects(decor.swingHits, false);
      if (!hits.length) return false;
      decor.kickSwing(1.25);
      return true;
    },
    setCarvedText(text: string) {
      pendingCarvedText = text;
      decor?.setCarvedText(text);
    },
    update(timeSec: number, dtSec?: number) {
      const dt = dtSec ?? (lastTime >= 0 ? Math.min(0.05, Math.max(0.004, timeSec - lastTime)) : 0.016);
      lastTime = timeSec;
      sway?.step(dt);
      decor?.update(timeSec, dt);
      for (const fn of accessoryUpdaters) fn(timeSec);

      if (looseMesh && looseState.length) {
        const topH = targetHeight * 0.86;
        let anyDirty = false;
        for (let i = 0; i < looseState.length; i++) {
          const s = looseState[i];
          if (s.ambient) {
            s.y += s.vy * dt;
            if (s.y < 0.05) s.y = topH;
            const px = s.x + Math.sin(timeSec * 0.9 + s.ph) * 0.42;
            const pz = s.z + Math.cos(timeSec * 0.75 + s.ph * 1.3) * 0.42;
            lp.set(px, s.y, pz);
            lq.setFromEuler(le.set(timeSec * 1.5 + s.ph, timeSec * 1.2 + s.ph, Math.sin(timeSec * 2.1 + s.ph) * 0.9));
            ls.setScalar(s.sz);
            looseMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
            anyDirty = true;
          } else if (s.life > 0) {
            s.x += (s.vx + Math.sin(timeSec * 2.2 + s.ph) * 0.25) * dt;
            s.y += s.vy * dt;
            s.z += (s.vz + Math.cos(timeSec * 1.9 + s.ph) * 0.25) * dt;
            s.vx *= Math.exp(-dt * 1.2);
            s.vz *= Math.exp(-dt * 1.2);
            if (s.y <= 0.04) {
              s.life = 0;
              ls.setScalar(0.0001);
              lp.set(0, -99, 0);
            } else {
              s.life = Math.max(0, s.life - dt * 0.12);
              lp.set(s.x, s.y, s.z);
              lq.setFromEuler(le.set(timeSec * 2.6 + s.ph, timeSec * 1.9 + s.ph, Math.sin(timeSec * 3.0 + s.ph)));
              ls.setScalar(s.sz * Math.min(1, s.life * 3));
            }
            looseMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
            anyDirty = true;
          }
        }
        if (anyDirty) looseMesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      disposed = true;
      decor?.dispose();
      decor = null;
      sway?.dispose();
      sway = null;
      // Detach borrowed shared prototype attributes BEFORE disposing InstancedBufferGeometries
      // so Three.js only frees per-scene `iShootId` + VAO and NEVER deletes the cached shared prototype VBOs!
      for (const ig of borrowedInstGeos) {
        ig.index = null;
        for (const key of Object.keys(ig.attributes)) {
          if (key !== "iShootId") delete ig.attributes[key];
        }
        ig.dispose();
      }
      borrowedInstGeos.length = 0;
      ownedMaterials.forEach((m) => m.dispose());
      ownedGeometries.forEach((g) => g.dispose());
      ownedTextures.forEach((t) => t.dispose());
      group.clear();
    },
  };
}
