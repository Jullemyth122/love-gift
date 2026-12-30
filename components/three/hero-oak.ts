// Photorealistic 3D English Oak Tree centerpiece ("Realistic 3D Oak Tree" by @thebuggeddev, optimized for WebGL 60 FPS).
// Loads our compact pre-baked binary asset (`public/models/hero-oak.bin.gz`, ~760 KB) containing:
//  · Real sculpted English Oak trunk, flared roots, gnarled boughs & 720 ranked outer branches (1 draw call)
//  · 9,000 importance-ranked canopy shoot clusters with real baked canopy AO (1 single InstancedMesh draw call!)
//  · Real furrowed bark height/AO/ID texture & real lobed oak leaf / 5-petal sakura blossom sprite atlases
// Supports ALL seasons & colors: summer oak, spring, sakura cherry blossom, multi-hue autumn, snowy winter, & any custom color!
import * as THREE from "three";
import { mix, toneFor, type ColorName, type HeroTreeSeason } from "@/lib/flower-spec";
import { random } from "./flora";

export interface HeroOakOptions {
  season: HeroTreeSeason;
  color?: ColorName;
  /** Target world height of the towering tree (default ~6.2 units -> 5x-8x taller than meadow flowers & characters!). */
  height?: number;
  /** True on mobile / low-power GPUs: uses the first 3,000 highest-importance canopy clusters for effortless 60 FPS. */
  lite?: boolean;
  /** Night / twilight lighting adjustment. */
  night?: boolean;
  /** Sunset warm rim & backlit leaf glow. */
  sunset?: boolean;
  /** Snow dust on upper bark surfaces & twigs (auto-true in winter or snowy weather). */
  snow?: boolean;
  /** Deterministic seed for subtle falling leaf/petal drift. */
  seed?: number;
  /** Optional shared wind time uniform (synced with meadow grass). */
  wind?: { value: number };
  /** True when user explicitly asked for cherry/blossom flowers on a custom-colored tree. */
  blossoms?: boolean;
}

export interface HeroOakHandle {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
  ready: Promise<void>;
}

interface ParsedOakData {
  woodGeo: THREE.BufferGeometry;
  clusters: number;
  clustPos: Uint16Array;
  clustDir: Int8Array;
  clustMeta: Uint8Array;
  qmax: number;
}

let cachedDataPromise: Promise<ParsedOakData> | null = null;
let cachedBarkTex: THREE.Texture | null = null;
let cachedOakLeafTex: THREE.Texture | null = null;
let cachedSakuraTex: THREE.Texture | null = null;
let cachedSprayGeo: THREE.BufferGeometry | null = null;

function loadTextureCached(url: string, srgb: boolean): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = srgb ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

function getOakTextures() {
  if (!cachedBarkTex) cachedBarkTex = loadTextureCached("/models/oak-bark.png", false);
  if (!cachedOakLeafTex) cachedOakLeafTex = loadTextureCached("/models/oak-leaves.png", true);
  if (!cachedSakuraTex) cachedSakuraTex = loadTextureCached("/models/sakura-blossoms.png", true);
  return { bark: cachedBarkTex, oakLeaves: cachedOakLeafTex, sakura: cachedSakuraTex };
}

/**
 * Compact 3-plane crossed botanical foliage spray card (only 6 triangles per cluster!) with gentle outward dome curve
 * so every shoot cluster looks genuinely volumetric from EVERY camera orbit angle — zero flat billboard popping!
 */
function getCrossedSprayGeometry(): THREE.BufferGeometry {
  if (cachedSprayGeo) return cachedSprayGeo;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // 3 intersecting planes tilted naturally around Y + slight botanical pitch so canopy stays lush from below & above!
  const planes: [number, number, number][] = [
    [0, 0.22, 0.0],
    [Math.PI / 3, -0.26, 0.16],
    [(2 * Math.PI) / 3, 0.28, -0.18],
  ];
  const basePts: [number, number, number, number][] = [
    [-0.5, -0.5, 0, 0],
    [0.5, -0.5, 1, 0],
    [0.5, 0.5, 1, 1],
    [-0.5, 0.5, 0, 1],
  ];
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  planes.forEach(([yaw, pitch, roll], pi) => {
    q.setFromEuler(e.set(pitch, yaw, roll, "YXZ"));
    const base = pi * 4;
    for (const [px, py, u, vt] of basePts) {
      v.set(px, py, 0).applyQuaternion(q);
      // Soft outward dome normal blended with upward sky normal for creamy realistic canopy shading!
      n.set(px * 0.45, 0.82 + py * 0.35, 0.25).applyQuaternion(q).normalize();
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(u, vt);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.userData.shared = true;
  cachedSprayGeo = geo;
  return geo;
}

/** Fetches and decodes `public/models/hero-oak.bin` ONCE using native browser gzip DecompressionStream. */
export function loadHeroOakData(): Promise<ParsedOakData> {
  if (cachedDataPromise) return cachedDataPromise;
  cachedDataPromise = (async () => {
    const res = await fetch("/models/hero-oak.bin");
    if (!res.ok) throw new Error(`hero-oak.bin HTTP ${res.status}`);
    let buf: ArrayBuffer;
    const raw = await res.arrayBuffer();
    // Detect whether CDN already auto-decompressed gzip or served raw gzip bytes (magic 0x1f 0x8b)
    const magic = new Uint8Array(raw, 0, 2);
    if (magic[0] === 0x1f && magic[1] === 0x8b) {
      const ds = new DecompressionStream("gzip");
      buf = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
    } else {
      buf = raw;
    }

    const view = new DataView(buf);
    const headerLen = view.getUint32(0, true);
    const headerStr = new TextDecoder().decode(new Uint8Array(buf, 4, headerLen)).replace(/\0+$/, "");
    const info = JSON.parse(headerStr) as {
      woodVerts: number;
      woodIndices: number;
      clusters: number;
      qmax: number;
    };

    const align4 = (n: number) => (n + 3) & ~3;
    let off = 4 + headerLen;
    const readView = <T extends ArrayBufferView>(Ctor: new (b: ArrayBuffer, o: number, l: number) => T, count: number, bpe: number): T => {
      const out = new Ctor(buf, off, count);
      off += align4(count * bpe);
      return out;
    };

    const woodPosU16 = readView(Uint16Array, info.woodVerts * 3, 2);
    const woodNorI8 = readView(Int8Array, info.woodVerts * 3, 1);
    const woodAOU8 = readView(Uint8Array, info.woodVerts, 1);
    const woodIdxU16 = readView(Uint16Array, info.woodIndices, 2);
    const clustPos = readView(Uint16Array, info.clusters * 3, 2).slice();
    const clustDir = readView(Int8Array, info.clusters * 3, 1).slice();
    const clustMeta = readView(Uint8Array, info.clusters * 4, 1).slice();

    // Unpack wood positions, normals & pre-baked canopy AO into one shared GPU BufferGeometry!
    const posF32 = new Float32Array(info.woodVerts * 3);
    const norF32 = new Float32Array(info.woodVerts * 3);
    const aoF32 = new Float32Array(info.woodVerts);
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
      // Smoothly lift deep interior branch AO so trunks & inner forks remain warm and sculptural
      const rawAO = (woodAOU8[i] / 255) ** 1.4;
      aoF32[i] = 0.28 + 0.72 * Math.min(1, rawAO * 1.45);
    }

    const woodGeo = new THREE.BufferGeometry();
    woodGeo.setAttribute("position", new THREE.BufferAttribute(posF32, 3));
    woodGeo.setAttribute("normal", new THREE.BufferAttribute(norF32, 3));
    woodGeo.setAttribute("aWoodAO", new THREE.BufferAttribute(aoF32, 1));
    woodGeo.setIndex(new THREE.BufferAttribute(woodIdxU16.slice(), 1));
    woodGeo.computeBoundingSphere();
    woodGeo.userData.shared = true;

    return {
      woodGeo,
      clusters: info.clusters,
      clustPos,
      clustDir,
      clustMeta,
      qmax: info.qmax,
    };
  })().catch((err) => {
    cachedDataPromise = null;
    throw err;
  });
  return cachedDataPromise;
}

/** Triplanar weathered English Oak bark material (faithful to @thebuggeddev's cork ridges, moss & winter snow!). */
function createOakBarkMaterial(barkTex: THREE.Texture, wind: { value: number }, snowAmt: number, isSakura: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.90,
    metalness: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBarkTex = { value: barkTex };
    shader.uniforms.uWind = wind;
    shader.uniforms.uSnow = { value: snowAmt };
    shader.uniforms.uSakuraBark = { value: isSakura ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aWoodAO;
        uniform float uWind;
        varying vec3 vObjPos;
        varying vec3 vObjNrm;
        varying float vWoodAO;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vObjPos = position;
        vObjNrm = normal;
        vWoodAO = aWoodAO;
        // Subtle organic trunk & bough sway higher up in the crown
        float bendH = clamp( ( position.y - 0.15 ) / 1.75, 0.0, 1.0 );
        float swayX = sin( uWind * 0.92 + position.z * 1.4 ) * 0.014 * bendH * bendH;
        float swayZ = cos( uWind * 0.76 + position.x * 1.3 ) * 0.011 * bendH * bendH;
        transformed.x += swayX;
        transformed.z += swayZ;`,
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
          // Seamless triplanar projection of @thebuggeddev's real English oak bark height/AO/cork-plate texture!
          vec3 nAbs = pow( abs( normalize( vObjNrm ) ), vec3( 4.0 ) );
          nAbs /= max( nAbs.x + nAbs.y + nAbs.z, 1e-4 );
          vec3 bX = texture2D( uBarkTex, vec2( vObjPos.z * 2.4, vObjPos.y * 1.35 ) ).rgb;
          vec3 bY = texture2D( uBarkTex, vec2( vObjPos.x * 2.4, vObjPos.z * 2.4 ) ).rgb;
          vec3 bZ = texture2D( uBarkTex, vec2( vObjPos.x * 2.4, vObjPos.y * 1.35 ) ).rgb;
          vec3 barkSample = bX * nAbs.x + bY * nAbs.y + bZ * nAbs.z;

          float h = barkSample.r;
          float bAO = barkSample.g;
          float plateId = barkSample.b;

          // Classic weathered English oak cork plates vs deep dark fissures (or smooth darker sakura cherry bark!)
          vec3 valley = mix( vec3( 0.075, 0.056, 0.042 ), vec3( 0.068, 0.048, 0.048 ), uSakuraBark );
          vec3 ridge = mix(
            mix( vec3( 0.195, 0.172, 0.138 ), vec3( 0.340, 0.308, 0.258 ), clamp( h * 0.72 + plateId * 0.42, 0.0, 1.0 ) ),
            mix( vec3( 0.165, 0.118, 0.115 ), vec3( 0.270, 0.205, 0.195 ), clamp( h * 0.65 + plateId * 0.35, 0.0, 1.0 ) ),
            uSakuraBark
          );
          vec3 col = mix( valley, ridge, smoothstep( 0.14, 0.58, h * ( 0.45 + 0.55 * bAO ) ) );
          // Subtle mossy algae tint along the base roots & upward-facing lower trunk crevices (off in snow)
          float moss = smoothstep( 0.62, 0.02, vObjPos.y ) * smoothstep( -0.1, 0.65, vObjNrm.y ) * ( 1.0 - uSnow );
          col = mix( col, col * vec3( 0.72, 0.92, 0.48 ) + vec3( 0.014, 0.032, 0.006 ), moss * 0.38 );
          // Apply real pre-baked canopy self-shadowing AO from light-2.json
          col *= ( 0.48 + 0.58 * vWoodAO ) * ( 0.65 + 0.35 * bAO );
          // Crisp natural winter snow resting on upper surfaces of trunk flare & gnarled limbs!
          if ( uSnow > 0.01 ) {
            float snowMask = smoothstep( 0.38, 0.80, normalize( vObjNrm ).y + ( h - 0.5 ) * 0.28 ) * uSnow;
            col = mix( col, vec3( 0.90, 0.94, 0.99 ), snowMask * 0.88 );
          }
          diffuseColor.rgb *= col;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `hero-oak-bark-v1-${snowAmt > 0 ? "snow" : "dry"}-${isSakura ? "sakura" : "oak"}`;
  return mat;
}

/** Resolves rich botanical 3-stop shaded→mid→sunlit + backlit color palette for any season or custom color! */
function canopyPalette(season: HeroTreeSeason, color?: ColorName) {
  if (season === "sakura") {
    if (color && color !== "pink") {
      const t = toneFor(color, "soft", "rose");
      return {
        deep: new THREE.Color(mix(t.base, "#201830", 0.22)),
        mid: new THREE.Color(t.body),
        lit: new THREE.Color(mix(t.edge, "#ffffff", 0.42)),
        thru: new THREE.Color(t.sheen),
        autumnMode: false,
        useBlossoms: true,
      };
    }
    return {
      deep: new THREE.Color("#c96588"),
      mid: new THREE.Color("#f7afc6"),
      lit: new THREE.Color("#fff0f5"),
      thru: new THREE.Color("#ff9ec0"),
      autumnMode: false,
      useBlossoms: true,
    };
  }
  if (season === "autumn") {
    return {
      deep: new THREE.Color("#7d2712"),
      mid: new THREE.Color("#d96b18"),
      lit: new THREE.Color("#f2be2c"),
      thru: new THREE.Color("#f58c1b"),
      autumnMode: true,
      useBlossoms: false,
    };
  }
  if (season === "winter") {
    if (color && color !== "white") {
      const t = toneFor(color, "pastel", "rose");
      return {
        deep: new THREE.Color(mix(t.base, "#8aa4c2", 0.45)),
        mid: new THREE.Color(mix(t.body, "#d9e8f8", 0.52)),
        lit: new THREE.Color("#f7fbff"),
        thru: new THREE.Color(mix(t.edge, "#c6e0ff", 0.5)),
        autumnMode: false,
        useBlossoms: color === "pink" || color === "lavender" || color === "red",
      };
    }
    return {
      deep: new THREE.Color("#8da2ba"),
      mid: new THREE.Color("#d4e2f0"),
      lit: new THREE.Color("#ffffff"),
      thru: new THREE.Color("#b8d4f0"),
      autumnMode: false,
      useBlossoms: false,
    };
  }
  if (season === "spring") {
    return {
      deep: new THREE.Color("#33661d"),
      mid: new THREE.Color("#6bb332"),
      lit: new THREE.Color("#b2df54"),
      thru: new THREE.Color("#9ce034"),
      autumnMode: false,
      useBlossoms: false,
    };
  }
  if (season === "custom" && color) {
    const t = toneFor(color, "true", "rose");
    const isBlossomColor = color === "pink" || color === "white" || color === "lavender";
    return {
      deep: new THREE.Color(mix(t.base, "#1a1822", 0.25)),
      mid: new THREE.Color(t.body),
      lit: new THREE.Color(mix(t.edge, "#fffaf0", 0.32)),
      thru: new THREE.Color(t.sheen),
      autumnMode: false,
      useBlossoms: isBlossomColor,
    };
  }
  // Classic @thebuggeddev sunlit English Oak summer green!
  return {
    deep: new THREE.Color("#223f15"),
    mid: new THREE.Color("#497527"),
    lit: new THREE.Color("#88ab3e"),
    thru: new THREE.Color("#79b32e"),
    autumnMode: false,
    useBlossoms: false,
  };
}

/** Instanced 1-draw-call canopy shader with 2x2 sprite atlas, real wind flutter & sunlit backlit leaf glow! */
function createOakCanopyMaterial(
  atlas: THREE.Texture,
  wind: { value: number },
  thruColor: THREE.Color,
  sunset: boolean,
  night: boolean,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: atlas,
    alphaTest: 0.44,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.uniforms.uThruColor = { value: thruColor.clone() };
    shader.uniforms.uBacklitStr = { value: night ? 0.14 : sunset ? 0.42 : 0.28 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 aTileOff;
        attribute vec2 aLeafAnim;
        uniform float uWind;
        varying vec2 vAtlasUv;`,
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vAtlasUv = uv * 0.5 + aTileOff;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Living breeze sway + individual twig-tip leaf flutter on the GPU (zero CPU loop overhead!)
        float ph = aLeafAnim.x;
        float mob = aLeafAnim.y;
        float flutter = sin( uWind * 2.15 + ph ) * 0.032 * mob;
        float gust = cos( uWind * 1.18 + ph * 0.65 ) * 0.024 * mob;
        transformed.x += flutter * ( uv.y - 0.5 ) * 2.0 + gust * 0.5;
        transformed.y += sin( uWind * 2.8 + ph * 1.4 ) * 0.014 * mob;
        transformed.z += gust * ( uv.x - 0.5 ) * 2.0;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uThruColor;
        uniform float uBacklitStr;
        varying vec2 vAtlasUv;`,
      )
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vAtlasUv );
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        // Botanical sunlit translucency & soft bounce inside the layered oak crown!
        {
          float lumaL = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
          reflectedLight.directDiffuse += uThruColor * diffuseColor.rgb * uBacklitStr * ( 0.35 + 0.65 * smoothstep( 0.05, 0.55, lumaL ) );
          reflectedLight.indirectDiffuse *= vec3( 1.04, 1.03, 0.98 );
        }`,
      );
  };
  mat.customProgramCacheKey = () => `hero-oak-canopy-v1-${sunset ? "sun" : night ? "night" : "day"}`;
  return mat;
}

/**
 * Builds the centerpiece Realistic 3D Oak Tree ("Realistic 3D Oak Tree" by @thebuggeddev) ready to drop into ANY
 * Aphrodite flower field, meadow, sakura hill, autumn grove, winter snowfield, aurora night, or character scene!
 */
export function buildHeroOakTree(options: HeroOakOptions): HeroOakHandle {
  const group = new THREE.Group();
  group.name = "HeroOakTree";
  const wind = options.wind ?? { value: 0 };
  const targetHeight = options.height ?? 6.2; // 5x-8x taller than meadow flowers & characters!
  // Source oak.json height is ~2.0 units (trunk root y=-0.06, crown top y=1.96)
  const scaleFactor = targetHeight / 2.02;
  const pal = canopyPalette(options.season, options.color);
  const useBlossoms = options.blossoms ?? pal.useBlossoms;
  const snowAmt = options.season === "winter" ? 0.95 : options.snow ? 0.65 : 0.0;
  const isSakura = options.season === "sakura" || useBlossoms;
  const rnd = random((options.seed ?? 1888) + 9021);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  let driftMesh: THREE.InstancedMesh | null = null;
  let driftData: { x: number; y: number; z: number; sp: number; ph: number; r: number; sz: number }[] = [];
  const driftM = new THREE.Matrix4();
  const driftQ = new THREE.Quaternion();
  const driftE = new THREE.Euler();
  const driftP = new THREE.Vector3();
  const driftS = new THREE.Vector3();
  let disposed = false;

  const ready = loadHeroOakData().then((data) => {
    if (disposed) return;
    const tex = getOakTextures();

    const treeRoot = new THREE.Group();
    treeRoot.scale.setScalar(scaleFactor);
    // Sink root flare cleanly ~0.04 units into the meadow turf so roots grip the ground with zero floating gap!
    treeRoot.position.y = -0.025 * scaleFactor;

    // 1. REAL Sculpted English Oak Trunk, Flared Roots, Gnarled Boughs & 720 Ranked Branches (1 draw call!)
    const barkMat = createOakBarkMaterial(tex.bark, wind, snowAmt, isSakura);
    ownedMaterials.push(barkMat);
    const woodMesh = new THREE.Mesh(data.woodGeo, barkMat);
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    woodMesh.userData.noAO = true;
    treeRoot.add(woodMesh);

    // 2. REAL Ranked Botanical Canopy (1 single InstancedMesh draw call — 60 FPS on desktop & phones!)
    const density = options.season === "winter"
      ? (options.lite ? 950 : 1650)
      : (options.lite ? 3200 : 7200);
    const count = Math.min(density, data.clusters);

    const sprayGeo = getCrossedSprayGeometry().clone();
    ownedGeometries.push(sprayGeo);

    const tileOffs = new Float32Array(count * 2);
    const leafAnims = new Float32Array(count * 2);
    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 3);

    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const spinQ = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const autGold = new THREE.Color("#f0be2c");
    const autOrange = new THREE.Color("#de6818");
    const autRed = new THREE.Color("#a82c18");
    const autOlive = new THREE.Color("#6e8026");

    // Cluster card scale tuned cleanly to density so desktop & mobile BOTH show lacy, airy sunlit English oak twigs!
    const densityBoost = options.season === "winter" ? 0.85 : options.lite ? 1.24 : 1.0;
    const baseSpraySize = (useBlossoms ? 0.140 : 0.118) * densityBoost;

    for (let i = 0; i < count; i++) {
      const px = (data.clustPos[i * 3] / 65535) * 2.9 - 1.45;
      const py = (data.clustPos[i * 3 + 1] / 65535) * 2.3 - 0.1;
      const pz = (data.clustPos[i * 3 + 2] / 65535) * 2.9 - 1.45;
      pos.set(px, py, pz);

      dir.set(data.clustDir[i * 3] / 127, data.clustDir[i * 3 + 1] / 127, data.clustDir[i * 3 + 2] / 127);
      if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0);
      else dir.normalize();

      quat.setFromUnitVectors(up, dir);
      spinQ.setFromAxisAngle(dir, rnd() * Math.PI * 2);
      quat.premultiply(spinQ);

      const aoRaw = data.clustMeta[i * 4] / 255;
      const branchHue = data.clustMeta[i * 4 + 1] / 255;
      const sizeRaw = data.clustMeta[i * 4 + 2] / 255;

      // Slightly fuller outer crown clusters & delicate wispy edge tips (exact oak canopy feathering!)
      const sz = baseSpraySize * (0.76 + sizeRaw * 0.42) * (0.86 + rnd() * 0.28);
      sc.set(sz, sz, sz);
      m4.compose(pos, quat, sc);
      m4.toArray(matrices, i * 16);

      // Sunlit canopy gradient: real baked light-2 AO + crown height + natural branch-by-branch variation!
      const heightT = THREE.MathUtils.clamp((py - 0.55) / 1.35, 0, 1);
      const radialT = THREE.MathUtils.clamp(Math.hypot(px, pz) / 1.18, 0, 1);
      const sunT = THREE.MathUtils.clamp(aoRaw * 0.58 + heightT * 0.34 + radialT * 0.16 + (rnd() - 0.5) * 0.14, 0, 1);

      if (pal.autumnMode) {
        // Organic branch-clustered autumn transformation (golden yellow -> fiery orange -> russet crimson -> olive)
        const age = THREE.MathUtils.clamp(branchHue * 0.68 + heightT * 0.24 + (rnd() - 0.5) * 0.18, 0, 1);
        if (age < 0.22) col.copy(autOlive).lerp(autGold, age / 0.22);
        else if (age < 0.58) col.copy(autGold).lerp(autOrange, (age - 0.22) / 0.36);
        else col.copy(autOrange).lerp(autRed, (age - 0.58) / 0.42);
        col.multiplyScalar(0.56 + 0.62 * sunT);
      } else {
        if (sunT < 0.48) col.copy(pal.deep).lerp(pal.mid, sunT / 0.48);
        else col.copy(pal.mid).lerp(pal.lit, (sunT - 0.48) / 0.52);
        // Subtle warm/cool per-branch organic pigment vibration
        col.offsetHSL((branchHue - 0.5) * 0.025, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05);
      }

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      const tile = Math.floor(rnd() * 4);
      tileOffs[i * 2] = (tile % 2) * 0.5;
      tileOffs[i * 2 + 1] = Math.floor(tile / 2) * 0.5;

      leafAnims[i * 2] = rnd() * Math.PI * 2;
      leafAnims[i * 2 + 1] = THREE.MathUtils.clamp((py - 0.35) / 1.55, 0.15, 1.0);
    }

    sprayGeo.setAttribute("aTileOff", new THREE.InstancedBufferAttribute(tileOffs, 2));
    sprayGeo.setAttribute("aLeafAnim", new THREE.InstancedBufferAttribute(leafAnims, 2));

    const canopyMat = createOakCanopyMaterial(
      useBlossoms ? tex.sakura : tex.oakLeaves,
      wind,
      pal.thru,
      Boolean(options.sunset),
      Boolean(options.night),
    );
    ownedMaterials.push(canopyMat);

    const canopyMesh = new THREE.InstancedMesh(sprayGeo, canopyMat, count);
    canopyMesh.instanceMatrix.array.set(matrices);
    canopyMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    canopyMesh.instanceColor.needsUpdate = true;
    canopyMesh.castShadow = true;
    canopyMesh.receiveShadow = true;
    canopyMesh.frustumCulled = false;
    canopyMesh.userData.noAO = true;
    treeRoot.add(canopyMesh);

    // 3. Gentle drifting falling sakura petals / golden autumn leaves spiraling lazily down from the giant crown!
    if (options.season === "sakura" || options.season === "autumn") {
      const pCount = options.lite ? 42 : 84;
      const petalGeo = new THREE.PlaneGeometry(0.055, 0.042);
      ownedGeometries.push(petalGeo);
      const petalMat = new THREE.MeshStandardMaterial({
        color: options.season === "sakura" ? "#ffd2e2" : "#f09c2b",
        roughness: 0.7,
        side: THREE.DoubleSide,
      });
      ownedMaterials.push(petalMat);
      driftMesh = new THREE.InstancedMesh(petalGeo, petalMat, pCount);
      driftMesh.frustumCulled = false;
      driftMesh.userData.noAO = true;
      driftData = Array.from({ length: pCount }, () => {
        const a = rnd() * Math.PI * 2;
        const rad = (0.35 + rnd() * 1.15) * scaleFactor;
        return {
          x: Math.cos(a) * rad,
          y: (0.2 + rnd() * 1.65) * scaleFactor,
          z: Math.sin(a) * rad,
          sp: 0.24 + rnd() * 0.34,
          ph: rnd() * Math.PI * 2,
          r: 0.25 + rnd() * 0.55,
          sz: 0.75 + rnd() * 0.75,
        };
      });
      const pc = new THREE.Color();
      for (let i = 0; i < pCount; i++) {
        if (options.season === "sakura") {
          pc.set(rnd() < 0.45 ? "#fff0f6" : "#f9b4cc");
        } else {
          pc.set(rnd() < 0.33 ? "#f2be2c" : rnd() < 0.66 ? "#de6a1a" : "#b8361c");
        }
        driftMesh.setColorAt(i, pc);
      }
      if (driftMesh.instanceColor) driftMesh.instanceColor.needsUpdate = true;
      group.add(driftMesh);
    }

    group.add(treeRoot);
  });

  return {
    group,
    ready,
    update(timeSec: number) {
      if (!driftMesh || !driftData.length) return;
      const topH = targetHeight * 0.88;
      for (let i = 0; i < driftData.length; i++) {
        const d = driftData[i];
        const y = ((d.y - timeSec * d.sp) % topH + topH) % topH + 0.08;
        const x = d.x + Math.sin(timeSec * 0.85 + d.ph) * d.r;
        const z = d.z + Math.cos(timeSec * 0.72 + d.ph * 1.3) * d.r;
        driftP.set(x, y, z);
        driftQ.setFromEuler(driftE.set(timeSec * 1.4 + d.ph, timeSec * 1.1 + d.ph, Math.sin(timeSec * 2 + d.ph) * 0.8));
        driftS.setScalar(d.sz);
        driftMesh.setMatrixAt(i, driftM.compose(driftP, driftQ, driftS));
      }
      driftMesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      ownedMaterials.forEach((m) => m.dispose());
      ownedGeometries.forEach((g) => g.dispose());
      group.clear();
    },
  };
}
