/**
 * The open field WALL-E, EVE and the snowman stand in when a time of day or weather is said, built to be painted (the
 * paint pass in environment.ts turns it into gouache by day and oil at sunset). Everything is made here from code:
 *  · the land: flat where they stand, rolling beyond, rising into hills, and falling away to the sea where the sun sets;
 *  · a worn dirt path winding past them toward the sea;
 *  · a thick meadow of grass and drifts of wildflowers, swaying (instanced, on the GPU);
 *  · a blossom tree and a leafy tree near them, groves of trees on the hills;
 *  · the sea, with the sun's (or moon's) glittering path across it;
 *  · painted clouds and a few birds wheeling over it all (by day and at sunset).
 * It all lives in one group that turns with the scene, so nothing slides when the view is turned.
 */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paint, random } from "./flora";
import { fieldGrass, meadowBlade, NOISE_GLSL, type Kit } from "./arrangements";
import { createDistantDandelionPuffMaterial, distantDandelionPuffGeometry, distantDandelionStemGeometry } from "./dandelion";
import { growTree, treeMaterials, type TreeKind } from "./trees";
import type { SkyLook } from "./environment";
import type { SurroundingsSet } from "./surroundings";

export type FieldOptions = {
  night: boolean; sunset: boolean; snow: boolean;
  /** Weather of any kind: its own clouds fill the sky, and birds stay home. */
  overcast: boolean;
  seed: number; sky: SkyLook; lite: boolean;
  /**
   * A scene of its own in the middle (a meadow, a pond, a waterfall, a picnic blanket): the field keeps this far clear of
   * it (no grass, flowers, trees or path inside), and stays flat a little beyond. 0 for the robots, who stand in it.
   */
  clear?: number;
  /** Keep the winding dirt footpath cleanly outside this radius even when grass seamlessly covers the middle (`clear: 0`). */
  pathClear?: number;
  /** Painted: its sky gets painted clouds too (unpainted, solid puffs look like plastic; the sky's own glow is enough). */
  painted?: boolean;
  /** How big the scene is: 1 for the robots (framed close), about 2 for flowers (framed twice as far); grass, flowers and trees grow with it. */
  scale?: number;
  /** The sea down in the sun's valley (default true). False round a scene with water of its own (a pond): the meadow just rolls on into the haze. */
  sea?: boolean;
  /** Pure field of dandelions: scatters thousands of dense swaying dandelion puffballs across the rolling hills to the treeline. */
  dandelionsOnly?: boolean;
  /** Optional hex tint for distant dandelion puffs (when colored dandelions or flying dandelion seeds are requested). */
  dandelionTint?: string;
  /** Keep the meadow clean lush emerald grass without distracting mixed wildflowers (used behind a solo hero dandelion). */
  noWildflowers?: boolean;
  /** Omit the dirt footpath for unbroken grassy/dandelion/snowy fields. */
  noPath?: boolean;
  /** Scatter festive winter wildflower fields across the snowy rolling hills strictly outside `clear` radius. */
  winterFlowers?: boolean;
  /** Keep the horizon open (no background tree groves or photobombing mid-frame trees) for scenic valley overlooks like twilight lantern hillsides. */
  openHorizon?: boolean;
  /** Omit ALL background trees & hill groves (used when a lone centerpiece Hero Oak Tree stands alone in the flower field!). */
  noTrees?: boolean;
  /** Carpet the entire rolling meadow & hills with dense wind-swaying flowers ("field full of flowers / flower planet")! */
  denseFlowers?: boolean;
  /** Custom flower-field color palette [petalHex, centerHex, weight] matching the user's described flowers! */
  flowerPalette?: [string, string, number][];
  /** True when stacked with multiple heavy systems (hero oak, aurora, characters): keeps meadow equally lush with leaner distant vertex counts. */
  heavyScene?: boolean;
};

const smooth = THREE.MathUtils.smoothstep;
const UP = new THREE.Vector3(0, 1, 0);

/** Smooth value noise over the land (0…1), and a few octaves of it, the same everywhere it's asked (seeded). */
function landNoise(seed: number) {
  const hash = (x: number, z: number) => {
    const h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const noise = (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x: number, z: number, octaves = 4) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let i = 0; i < octaves; i++) { sum += amp * noise(x, z); norm += amp; x = x * 2.03 + 17.3; z = z * 2.03 + 9.1; amp *= 0.5; }
    return sum / norm;
  };
}

/** Short turf seen close up: thin strokes of lighter and darker blades over a mid tone, grey so the land's own color shows. */
function turfTexture() {
  const rnd = random(23);
  const texture = paint(512, (g, s) => {
    g.fillStyle = "#c4c4c4"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26000; i++) {
      const x = rnd() * s, y = rnd() * s, len = 3 + rnd() * 7, lean = (rnd() - 0.5) * 4, shade = rnd();
      g.strokeStyle = shade > 0.55 ? `rgba(255,255,240,${0.18 + rnd() * 0.25})` : `rgba(40,48,30,${0.14 + rnd() * 0.22})`;
      g.lineWidth = 0.8 + rnd() * 0.9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** A lumpy ball (a cloud's puff, a tree's mass of leaves): an icosphere pushed in and out by noise, smooth-shaded. */
function lump(rnd: () => number, detail = 2) {
  const raw = new THREE.IcosahedronGeometry(1, detail); raw.deleteAttribute("normal"); raw.deleteAttribute("uv");
  const g = mergeVertices(raw); raw.dispose();
  const p = g.attributes.position, v = new THREE.Vector3(), k = [rnd() * 9, rnd() * 9, rnd() * 9];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 3.1 + k[0]) * Math.sin(v.y * 2.7 + k[1]) + 0.08 * Math.sin(v.z * 6.3 + k[2]));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A flower in the grass: a short stem and a little five-petaled head turned up toward the light, as one shape. */
function wildflower(head: THREE.Color, eye: THREE.Color) {
  const stemColor = new THREE.Color("#3f6a2c"), parts: THREE.BufferGeometry[] = [];
  const paintAll = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const colors: number[] = [];
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    return g;
  };
  const H = 0.13;
  parts.push(paintAll(new THREE.PlaneGeometry(0.005, H).translate(0, H / 2, 0), stemColor));
  const petals = new THREE.CircleGeometry(0.034, 15), p = petals.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), r = Math.hypot(x, y) * (0.62 + 0.38 * Math.abs(Math.cos(a * 2.5)));
    p.setXY(i, Math.cos(a) * r, Math.sin(a) * r);
  }
  const face = (g: THREE.BufferGeometry, lift: number) => g.rotateX(-Math.PI / 2 + 0.75).translate(0, H + lift, 0.004);
  parts.push(paintAll(face(petals, 0), head));
  parts.push(paintAll(face(new THREE.CircleGeometry(0.01, 8), 0.002), eye));
  const g = mergeGeometries(parts)!;
  parts.forEach(x => x.dispose());
  g.computeVertexNormals();
  return g;
}

/**
 * The sea: deep water reflecting the sky (from the light all round), its surface rippled by moving noise, and the sun's
 * (or moon's) path glittering across it toward the viewer.
 */
function seaMaterial(o: FieldOptions, wind: { value: number }) {
  const material = new THREE.MeshStandardMaterial({ color: o.night ? "#0b1a30" : o.sunset ? "#2c4a6a" : "#215c7c", roughness: 0.16, metalness: 0, envMapIntensity: 1.1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uSun = { value: new THREE.Vector3(...o.sky.glowDir).normalize() };
    shader.uniforms.uSunColor = { value: new THREE.Color(o.sky.glow) };
    shader.uniforms.uTime = wind;
    shader.uniforms.uGlitter = { value: o.night ? 0.4 : 1 }; // (the moon's path softer than the sun's)
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform vec3 uSun;\nvarying vec3 vSeaW;\nvarying vec2 vSeaLocal;\nvarying vec3 vSunW;\nvarying vec3 vSeaRight;\nvarying vec3 vSeaUp;\nvarying vec3 vSeaFwd;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvSeaW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvSeaLocal = transformed.xz;\nmat3 seaRot = mat3( modelMatrix );\nvSunW = normalize( seaRot * uSun );\nvSeaRight = normalize( seaRot[0] );\nvSeaUp = normalize( seaRot[1] );\nvSeaFwd = normalize( seaRot[2] );");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec3 uSunColor;\nuniform float uTime;\nuniform float uGlitter;\nvarying vec3 vSeaW;\nvarying vec2 vSeaLocal;\nvarying vec3 vSunW;\nvarying vec3 vSeaRight;\nvarying vec3 vSeaUp;\nvarying vec3 vSeaFwd;\n${NOISE_GLSL}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        // Sample waves in stable sea-local space so water never slides, stretches, or follows camera rotation.
        vec2 sw = vSeaLocal;
        float w1 = vnoise3( vec3( sw * vec2( 0.8, 2.4 ), uTime * 0.45 ) ), w2 = vnoise3( vec3( sw * vec2( 2.2, 5.6 ) + 9.0, uTime * 0.8 ) );
        vec3 ripple = vec3( ( w1 - 0.5 ) * 0.22 + ( w2 - 0.5 ) * 0.12, 0.0, ( w2 - 0.5 ) * 0.3 );
        vec3 rippleW = vSeaRight * ripple.x + vSeaUp * ripple.y + vSeaFwd * ripple.z;
        normal = normalize( normal + ( viewMatrix * vec4( rippleW, 0.0 ) ).xyz );`)
      .replace("#include <opaque_fragment>", `
        {
          vec3 V = normalize( vSeaW - cameraPosition );
          vec2 sw2 = vSeaLocal;
          float g1 = vnoise3( vec3( sw2 * vec2( 1.1, 3.4 ), uTime * 0.6 ) ), g2 = vnoise3( vec3( sw2 * vec2( 3.3, 8.1 ) + 4.0, uTime * 1.1 ) );
          vec3 localN = normalize( vec3( ( g1 - 0.5 ) * 0.2 + ( g2 - 0.5 ) * 0.14, 1.0, ( g2 - 0.5 ) * 0.42 ) );
          vec3 N = normalize( vSeaRight * localN.x + vSeaUp * localN.y + vSeaFwd * localN.z );
          float facing = clamp( dot( reflect( V, N ), vSunW ), 1e-4, 1.0 );
          outgoingLight += min( uSunColor * uGlitter * ( pow( facing, 700.0 ) * 7.0 + pow( facing, 60.0 ) * 0.3 + pow( facing, 9.0 ) * 0.04 ), vec3( 6.0 ) );
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "field-sea";
  return material;
}

/** A painted cumulus: a cluster of soft puffs, flat underneath, lit by the sun and tinted by the sky round it. */
function cloud(rnd: () => number, material: THREE.Material, lit: THREE.Color, shade: THREE.Color) {
  const puffs: THREE.BufferGeometry[] = [];
  const count = 7 + Math.floor(rnd() * 6), width = 4 + rnd() * 4;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5, r = (0.9 + rnd() * 0.8) * (1 - Math.abs(t) * 0.9) * 1.6;
    const g = lump(rnd, 2).scale(r * 1.3, r, r).translate(t * width + (rnd() - 0.5) * 0.6, r * 0.35 + rnd() * 0.5, (rnd() - 0.5) * 1.2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) p.setY(k, p.getY(k) * 0.2); // (a flat base)
    g.computeVertexNormals();
    puffs.push(g);
  }
  const g = mergeGeometries(puffs)!;
  puffs.forEach(x => x.dispose());
  // Bright where the light falls on the tops, the shadowed sky color underneath.
  const p = g.attributes.position, nrm = g.attributes.normal, colors: number[] = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(shade).lerp(lit, smooth(nrm.getY(i) * 0.6 + p.getY(i) * 0.25, -0.3, 0.7));
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.noAO = true;
  return mesh;
}

/** Builds a sculpted avian fuselage + head/beak + forked swallow/gull tail with vertical sunlit/shadow shading. */
function birdBodyGeometry(shade: THREE.Color, lit: THREE.Color) {
  // Smooth streamlined cross-sections along +Z (forward) from tail base (-0.14) to beak tip (+0.19).
  const rings: [number, number, number, number][] = [
    [-0.14, 0.011, 0.005, 0.005],
    [-0.075, 0.020, 0.013, 0.002],
    [0.0, 0.028, 0.021, 0.0],
    [0.06, 0.025, 0.020, 0.003],
    [0.105, 0.014, 0.012, 0.010],
    [0.145, 0.016, 0.014, 0.014],
    [0.19, 0.002, 0.002, 0.010],
  ];
  const segs = 6;
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (let r = 0; r < rings.length; r++) {
    const [z, rx, ry, y0] = rings[r];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.cos(a) * rx, y = y0 + Math.sin(a) * ry;
      pos.push(x, y, z);
      const t = smooth(Math.sin(a), -0.7, 0.85);
      c.copy(shade).lerp(lit, t);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s, b = r * segs + ((s + 1) % segs);
      const d = (r + 1) * segs + s, e = (r + 1) * segs + ((s + 1) % segs);
      idx.push(a, d, b, b, d, e);
    }
  }
  // Forked swallow/gull tail fan extending backward along -Z.
  const base = pos.length / 3;
  const tailPts: [number, number, number, number][] = [
    [0, 0.005, -0.11, 0.55],
    [-0.016, 0.004, -0.135, 0.45],
    [0.016, 0.004, -0.135, 0.45],
    [-0.056, 0.008, -0.245, 0.65],
    [0, 0.004, -0.188, 0.5],
    [0.056, 0.008, -0.245, 0.65],
  ];
  for (const [x, y, z, t] of tailPts) {
    pos.push(x, y, z);
    c.copy(shade).lerp(lit, t);
    col.push(c.r, c.g, c.b);
  }
  idx.push(base, base + 1, base + 4, base + 1, base + 3, base + 4, base, base + 4, base + 2, base + 2, base + 4, base + 5);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Builds a cambered wing strip from an array of cross-sections: [x, zLead, yLead, zMid, yMid, zTrail, yTrail]. */
function buildWingStrip(sections: number[][], tip: [number, number, number] | null, shade: THREE.Color, lit: THREE.Color) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (let i = 0; i < sections.length; i++) {
    const [x, zL, yL, zM, yM, zT, yT] = sections[i];
    const spanFade = i / Math.max(1, sections.length - 1);
    const pts: [number, number, number, number][] = [
      [x, yL, zL, 0.88 - spanFade * 0.15],
      [x, yM, zM, 0.95 - spanFade * 0.2],
      [x, yT, zT, 0.28],
    ];
    for (const [px, py, pz, t] of pts) {
      pos.push(px, py, pz);
      c.copy(shade).lerp(lit, t);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  if (tip) {
    const last = (sections.length - 1) * 3;
    const tipIdx = pos.length / 3;
    pos.push(tip[0], tip[1], tip[2]);
    c.copy(shade).lerp(lit, 0.52);
    col.push(c.r, c.g, c.b);
    idx.push(last, tipIdx, last + 1, last + 1, tipIdx, last + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Two atmospheric depth layers of sculpted, articulated horizon birds flying straight & steady
 * across the open skyline in loose organic V-echelons: true local-space flight heading (never
 * twisted by camera/world orbit), crisp 2-segment wingbeats (shoulder + phase-lagged wrist flex),
 * natural flap-burst -> arched M-glide cycles, and soft sky-haze aerial perspective.
 */
function birds(rnd: () => number, o: FieldOptions, ahead: THREE.Vector2, left: THREE.Vector2, clear: number, scale: number) {
  const flock = new THREE.Group();
  const horizonCol = new THREE.Color(o.sky.horizon);
  const glowCol = new THREE.Color(o.sky.glow);
  const hazeCol = horizonCol.clone().lerp(glowCol, o.sunset ? 0.36 : 0.14);

  // Inner arm (shoulder -> wrist, forward cambered gull/swallow sweep) and outer primary (wrist -> sleek crescent tip).
  const innerSections = [
    [0.010, 0.064, 0.006, 0.004, 0.019, -0.082, 0.000],
    [0.105, 0.084, 0.018, 0.016, 0.030, -0.074, 0.006],
    [0.200, 0.090, 0.022, 0.022, 0.030, -0.060, 0.009],
    [0.290, 0.076, 0.015, 0.016, 0.021, -0.048, 0.004],
  ];
  const outerSections = [
    [-0.006, 0.062, 0.000, 0.002, 0.006, -0.062, -0.008],
    [0.100, 0.042, 0.004, -0.016, 0.007, -0.068, -0.006],
    [0.205, -0.004, 0.002, -0.046, 0.003, -0.082, -0.005],
    [0.310, -0.062, -0.002, -0.088, -0.001, -0.104, -0.006],
  ];
  const outerTip: [number, number, number] = [0.415, -0.009, -0.142];

  const makeLayerAssets = (hazeMix: number) => {
    const baseShade = new THREE.Color(o.sunset ? "#3c2732" : "#3a4a60").lerp(hazeCol, hazeMix);
    const baseLit = new THREE.Color(o.sunset ? "#9c6d62" : "#d8e5f2").lerp(hazeCol, hazeMix * 0.8);
    return {
      body: birdBodyGeometry(baseShade, baseLit),
      inner: buildWingStrip(innerSections, null, baseShade, baseLit),
      outer: buildWingStrip(outerSections, outerTip, baseShade, baseLit),
      material: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }),
    };
  };

  const nearAssets = makeLayerAssets(0.24);
  const farAssets = makeLayerAssets(0.52);

  interface HorizonBird {
    root: THREE.Group;
    innerL: THREE.Group;
    outerL: THREE.Group;
    innerR: THREE.Group;
    outerR: THREE.Group;
    baseScale: number;
    /** Unit horizontal flight direction in `flock` local space (strictly straight heading!). */
    dirX: number;
    dirZ: number;
    /** Base anchor point at track progress = 0 (flock center + V-echelon slot). */
    originX: number;
    originZ: number;
    altBase: number;
    /** Forward cruise speed (units/sec) and half-length of seamless off-screen wrap corridor. */
    speed: number;
    halfSpan: number;
    startDist: number;
    phase: number;
    flapFreq: number;
    cycleLen: number;
    flapDuty: number;
  }

  const members: HorizonBird[] = [];
  const spawnFlock = (
    count: number,
    assets: ReturnType<typeof makeLayerAssets>,
    cfg: {
      depthCenter: number;
      altCenter: number;
      dirSign: 1 | -1;
      skewAngle: number;
      speed: number;
      halfSpan: number;
      startProgress: number;
      scaleMin: number;
      scaleSpan: number;
    },
  ) => {
    // Straight horizon travel vector: primarily across `left` with a gentle natural diagonal angle.
    const cosA = Math.cos(cfg.skewAngle), sinA = Math.sin(cfg.skewAngle);
    const dirX = (left.x * cfg.dirSign) * cosA + ahead.x * sinA;
    const dirZ = (left.y * cfg.dirSign) * cosA + ahead.y * sinA;
    const dirLen = Math.hypot(dirX, dirZ) || 1;
    const fx = dirX / dirLen, fz = dirZ / dirLen;
    // Perpendicular right vector in XZ plane for V-formation echelon spacing.
    const rx = -fz, rz = fx;
    const centerX = ahead.x * cfg.depthCenter;
    const centerZ = ahead.y * cfg.depthCenter;

    for (let i = 0; i < count; i++) {
      const root = new THREE.Group();
      // YXZ Euler order lets yaw align +Z dead-straight along (fx, fz), then subtle climb/glide pitch cleanly in local space!
      root.rotation.order = "YXZ";
      const body = new THREE.Mesh(assets.body, assets.material);

      const innerL = new THREE.Group();
      const innerLMesh = new THREE.Mesh(assets.inner, assets.material);
      const outerL = new THREE.Group();
      outerL.position.set(0.285, 0.015, 0.016);
      const outerLMesh = new THREE.Mesh(assets.outer, assets.material);
      outerL.add(outerLMesh);
      innerL.add(innerLMesh, outerL);

      // Static X-mirror parent lets innerR/outerR share the exact same shoulder/wrist angles symmetrically.
      const rightMirror = new THREE.Group();
      rightMirror.scale.x = -1;
      const innerR = new THREE.Group();
      const innerRMesh = new THREE.Mesh(assets.inner, assets.material);
      const outerR = new THREE.Group();
      outerR.position.set(0.285, 0.015, 0.016);
      const outerRMesh = new THREE.Mesh(assets.outer, assets.material);
      outerR.add(outerRMesh);
      innerR.add(innerRMesh, outerR);
      rightMirror.add(innerR);

      root.add(body, innerL, rightMirror);
      const baseScale = cfg.scaleMin + rnd() * cfg.scaleSpan;
      root.scale.setScalar(baseScale);
      root.traverse(obj => { obj.userData.noAO = true; });
      flock.add(root);

      // Clean organic V-formation / echelon behind the flock leader (zero overlapping or drifting sideways).
      const rank = Math.ceil(i / 2);
      const side = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
      const trailBack = rank * 1.45 + rnd() * 0.45;
      const wingOut = side * (0.95 + rank * 0.85) + (rnd() - 0.5) * 0.35;
      const altSlot = (rnd() - 0.5) * 0.42 + rank * 0.14;

      members.push({
        root, innerL, outerL, innerR, outerR, baseScale,
        dirX: fx, dirZ: fz,
        originX: centerX + rx * wingOut,
        originZ: centerZ + rz * wingOut,
        altBase: cfg.altCenter + altSlot,
        speed: cfg.speed,
        halfSpan: cfg.halfSpan,
        startDist: cfg.startProgress - trailBack,
        phase: rnd() * Math.PI * 2,
        flapFreq: 13.8 + rnd() * 2.2,
        cycleLen: 5.8 + rnd() * 2.2,
        flapDuty: 0.42 + rnd() * 0.14,
      });
    }
  };

  // Main horizon flock (6 sculpted birds) flying straight & steady in a clean V-echelon across the sky.
  spawnFlock(6, nearAssets, {
    depthCenter: 26 + clear,
    altCenter: 4.1 + (scale - 1) * 1.15,
    dirSign: 1,
    skewAngle: 0.08,
    speed: 1.72,
    halfSpan: 36,
    startProgress: -7 + (rnd() - 0.5) * 4,
    scaleMin: 0.84,
    scaleSpan: 0.20,
  });

  // Far distant horizon flock (5 smaller, hazier silhouettes) crossing cleanly higher & deeper in the sky.
  spawnFlock(5, farAssets, {
    depthCenter: 37 + clear,
    altCenter: 3.05 + (scale - 1) * 0.9,
    dirSign: -1,
    skewAngle: -0.06,
    speed: 1.32,
    halfSpan: 42,
    startProgress: -14 + (rnd() - 0.5) * 5,
    scaleMin: 0.62,
    scaleSpan: 0.16,
  });

  return {
    object: flock,
    update(t: number) {
      for (const m of members) {
        const span = m.halfSpan * 2;
        const dist = (((t * m.speed + m.startDist + m.halfSpan) % span) + span) % span - m.halfSpan;

        // Subtle thermal undulation along the straight flight line (never sideways zig-zagging!).
        const waveArg = dist * 0.085 + m.phase;
        const thermalY = Math.sin(waveArg) * 0.18;
        const dyDt = Math.cos(waveArg) * 0.18 * 0.085 * m.speed;

        // Natural flap-burst -> thermal soar/glide rhythm (3–5 crisp wingbeats, then smooth arched-M glide).
        const cyc = (((t + m.phase * 1.7) % m.cycleLen) + m.cycleLen) % m.cycleLen / m.cycleLen;
        const flapEnv = smooth(cyc, 0.0, 0.07) * (1 - smooth(cyc, m.flapDuty, m.flapDuty + 0.12));

        // 2-segment articulated avian wingbeat:
        //  · Asymmetric power downstroke + clean upstroke recovery on shoulder (`inner`)
        //  · Phase-lagged wrist (`outer`) folds downward on upstroke (low drag) & snaps open on downstroke (lift!)
        const wPhase = t * m.flapFreq + m.phase * 3.1;
        const flapShoulder = 0.06 + (Math.sin(wPhase) - 0.18 * Math.sin(2 * wPhase)) * 0.60;
        const flapWrist = -0.22 + (Math.sin(wPhase - 0.92) - 0.14 * Math.cos(wPhase - 0.35)) * 0.58;
        const flapPitch = -Math.cos(wPhase) * 0.14;

        // Smooth blend between active wingbeat and classic arched-M soaring glide pose.
        const shoulder = THREE.MathUtils.lerp(0.20, flapShoulder, flapEnv);
        const wrist = THREE.MathUtils.lerp(-0.30, flapWrist, flapEnv);
        const wingPitch = THREE.MathUtils.lerp(0.03, flapPitch, flapEnv);
        // Gentle vertical lift heave on each power downstroke (Newtonian push-off).
        const bodyHeave = -Math.cos(wPhase) * 0.028 * flapEnv;

        const px = m.originX + m.dirX * dist;
        const pz = m.originZ + m.dirZ * dist;
        const py = m.altBase + thermalY + bodyHeave;

        // Seamless fade near far off-screen corridor ends so birds enter/exit the horizon gracefully.
        const edgeFade = smooth(m.halfSpan - Math.abs(dist), 0, 5.5);
        m.root.visible = edgeFade > 0.01;
        m.root.scale.setScalar(m.baseScale * edgeFade);
        m.root.position.set(px, py, pz);

        // Exact local-space heading: +Z beak faces dead-straight along (dirX, dirZ) at every camera orbit angle!
        m.root.rotation.y = Math.atan2(m.dirX, m.dirZ);
        m.root.rotation.x = -Math.atan2(dyDt, m.speed);
        m.root.rotation.z = 0;

        m.innerL.rotation.z = m.innerR.rotation.z = shoulder;
        m.innerL.rotation.x = m.innerR.rotation.x = wingPitch;
        m.outerL.rotation.z = m.outerR.rotation.z = wrist;
      }
    },
  };
}

/**
 * Shared exact footprint of the open field's winding dirt footpath (1 on the path, 0 off it).
 * Used both by `openField()` (terrain color, grass, wildflowers, trees) and by `meadow()` in `arrangements.ts`
 * so ZERO flowers, stems, leaves, or grass blades ever grow on the dirt footpath in any flower field.
 */
export function createFieldPath(sky: SkyLook, seed: number, pathClear: number, scale: number, disabled = false) {
  const fbm = landNoise(seed % 97);
  const FLAT = Math.max(3.5, pathClear + 1.5);
  const sun = new THREE.Vector3(...sky.glowDir).normalize(), sunAngle = Math.atan2(sun.x, sun.z);
  const ahead = new THREE.Vector2(Math.sin(sunAngle), Math.cos(sunAngle)), left = new THREE.Vector2(ahead.y, -ahead.x);
  return (x: number, z: number, pad = 0) => {
    if (disabled) return 0;
    const s = x * ahead.x + z * ahead.y, l = x * left.x + z * left.y;
    // Bends smoothly around the entire flower meadow, passing cleanly beside it on the left toward the sea.
    const middle = 1.3 * Math.sin(s * 0.2 + 0.95)
      + 0.25 * Math.sin(s * 0.53 + 2)
      + Math.max(0, pathClear + 0.95 - 1.3) * Math.exp(-((s / (pathClear + 3.2)) ** 2));
    const width = (0.36 - 0.14 * smooth(s, 0, 16)) * Math.min(scale, 1.5) + pad;
    const d = Math.abs(l - middle) + (fbm(x * 1.3 + 40, z * 1.3, 2) - 0.5) * 0.14;
    return (1 - smooth(d, width * 0.7, width * 1.2)) * (1 - smooth(s, FLAT + 8.5, FLAT + 13.5)) * (1 - smooth(-s, 9 * scale, 12 * scale));
  };
}

export function openField(kit: Kit, o: FieldOptions): SurroundingsSet {
  const group = new THREE.Group(), rnd = random(o.seed), fbm = landNoise(o.seed % 97), c2 = new THREE.Color();
  const CLEAR = o.clear ?? 0, PATH_CLEAR = Math.max(CLEAR, o.pathClear ?? 0), S = o.scale ?? 1, FLAT = Math.max(3.5, PATH_CLEAR + 1.5);
  // The frame of the walk: "ahead" toward the sun (where the sea is), "left" across it.
  const sun = new THREE.Vector3(...o.sky.glowDir).normalize(), sunAngle = Math.atan2(sun.x, sun.z);
  const ahead = new THREE.Vector2(Math.sin(sunAngle), Math.cos(sunAngle)), left = new THREE.Vector2(ahead.y, -ahead.x);
  const place = (s: number, l: number, out = new THREE.Vector3()) => out.set(ahead.x * s + left.x * l, 0, ahead.y * s + left.y * l);
  const turnOf = (x: number, z: number) => { const t = Math.atan2(x, z) - sunAngle; return Math.atan2(Math.sin(t), Math.cos(t)); };
  const SEA = -0.35;
  /** How far the land has fallen away to the sea (toward the sun, past the meadow). */
  const SEAS = o.sea ?? true;
  const shoreOf = (x: number, z: number) => !SEAS ? 0 : smooth(Math.hypot(x, z), FLAT + 8.5, FLAT + 15.5) * Math.exp(-((turnOf(x, z) / 0.6) ** 2));
  /** The path: 1 on it, 0 off it. It winds from behind the viewer, past them on their left, on toward the sea. */
  const pathAt = createFieldPath(o.sky, o.seed, PATH_CLEAR, S, Boolean(o.noPath || o.dandelionsOnly));
  const onShore = (x: number, z: number, h: number) => SEAS && (h < SEA + 0.22 || shoreOf(x, z) > 0.10);
  const heightAt = (x: number, z: number) => {
    const r = Math.hypot(x, z), turn = turnOf(x, z);
    const toward = Math.exp(-((turn / 0.55) ** 2)), valley = 1 - 0.95 * toward;
    // (The land rolls gently, and slopes down toward the sea where the sun is, so the water shows past them.)
    const rolling = smooth(r, FLAT, FLAT + 6.5) * 0.4 * (fbm(x * 0.11 + 3, z * 0.11 + 5, 3) - 0.45) * (1 - 0.7 * toward) - toward * smooth(r, FLAT + 1.5, FLAT + 9.5) * 0.3;
    const hills = smooth(r, FLAT + 5.5, 27 + CLEAR) * (0.8 + 3.2 * fbm(x * 0.05 + 11, z * 0.05 + 2, 3)) * valley;
    const shore = shoreOf(x, z);
    // (With no sea, the hills crest and roll down again far off, so their skyline is a rounded ridge in the haze, not
    // the land's cut edge.)
    if (!SEAS) {
      // (And no long valley down to it: hill after rounded hill all round, lower where the sun is so it still shows.)
      const knolls = smooth(r, FLAT + 6, 24 + CLEAR) * (0.25 + 3 * fbm(x * 0.085 + 11, z * 0.085 + 2, 4) ** 2) * (1 - 0.7 * Math.exp(-((turn / 0.4) ** 2)));
      return rolling + knolls * (1 - smooth(r, 32 + CLEAR, 48)) - 1.2 * smooth(r, 40, 52) - pathAt(x, z) * 0.012;
    }
    return (rolling + hills) * (1 - shore) + (SEA - 0.6) * shore - pathAt(x, z) * 0.012;
  };
  // The meadow's colors: wide patches of lusher and drier grass, a finer mottle, the path's earth and the beach's sand.
  const richGreen = o.dandelionsOnly || o.noWildflowers;
  const mid = new THREE.Color(o.snow ? "#e9eef5" : richGreen ? "#487c2e" : "#5f8a3c"), lush = new THREE.Color(o.snow ? "#dfe6f0" : richGreen ? "#2b561d" : "#3f6c2e");
  const dry = new THREE.Color(o.snow ? "#f4f6fa" : richGreen ? "#6a8b38" : o.sunset ? "#9a9445" : "#8d9a48");
  const earth = new THREE.Color(o.snow ? "#d6dbe4" : "#a08a62"), worn = new THREE.Color(o.snow ? "#e2e6ee" : "#bba783"), sand = new THREE.Color(o.snow ? "#eef1f6" : "#d2bd92");
  const grassAt = (x: number, z: number, out: THREE.Color) => {
    const wide = fbm(x * 0.16, z * 0.16), small = fbm(x * 0.55 + 7, z * 0.55 + 3, 3);
    out.copy(mid).lerp(lush, smooth(0.52 - wide, 0, 0.22)).lerp(dry, smooth(small, 0.55, 0.78) * 0.55);
    out.multiplyScalar(0.9 + 0.2 * fbm(x * 1.4 + 1, z * 1.4 + 8, 2));
    // (A touch less saturated than paint: real grass is greyer than it looks.)
    const grey = out.r * 0.3 + out.g * 0.59 + out.b * 0.11;
    return out.lerp(c2.setRGB(grey, grey, grey), o.snow ? 0 : 0.16);
  };
  const landAt = (x: number, z: number, h: number, out: THREE.Color) => {
    grassAt(x, z, out);
    const path = pathAt(x, z);
    if (path > 0) out.lerp(c2.copy(earth).lerp(worn, smooth(path, 0.6, 1) * fbm(x * 3 + 2, z * 3, 2)), path);
    return out.lerp(sand, (1 - smooth(h, SEA + 0.12, SEA + 0.45)) * smooth(shoreOf(x, z), 0.05, 0.3));
  };

  // The land: rings closer together near the middle, where it's seen up close, out past the haze.
  const RINGS = o.lite ? 68 : (o.heavyScene ? 84 : 96);
  const SPOKES = o.lite ? 112 : (o.heavyScene ? 140 : 160);
  const REACH = 52, positions: number[] = [], colors: number[] = [], uvs: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) {
    const r = REACH * (i / RINGS) ** 1.8;
    for (let j = 0; j < SPOKES; j++) {
      const a = (j / SPOKES) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = heightAt(x, z);
      positions.push(x, h - 0.002, z);
      landAt(x, z, h, c); colors.push(c.r, c.g, c.b);
      uvs.push(x * 1.5, z * 1.5);
      if (i < RINGS) {
        const a0 = i * SPOKES + j, a1 = i * SPOKES + (j + 1) % SPOKES, b0 = a0 + SPOKES, b1 = a1 + SPOKES;
        index.push(a0, b0, a1, a1, b0, b1);
      }
    }
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  terrain.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  terrain.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  terrain.setIndex(index);
  terrain.computeVertexNormals();
  const land = new THREE.Mesh(terrain, new THREE.MeshStandardMaterial({ vertexColors: true, map: o.snow ? null : turfTexture(), roughness: o.snow ? 0.8 : 1 }));
  land.receiveShadow = true; land.userData.ground = true; land.userData.quietInk = true;
  group.add(land);

  // The sea, out where the land falls away toward the sun.
  if (SEAS) {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2), seaMaterial(o, kit.wind));
    sea.position.y = SEA; sea.userData.noAO = true;
    group.add(sea);
  }

  // Full-scenery continuous rolling grass carpet covering ALL grassy hills & foreground (zero circular island cutout!):
  // Single GPU InstancedMesh draw call of sculpted curved-normal blades swept by rolling diagonal wind waves.
  const free = (x: number, z: number) => pathAt(x, z, 0.12) < 0.06 && Math.hypot(x, z) > CLEAR && !onShore(x, z, heightAt(x, z));
  const count = Math.round(o.snow ? 0 : o.lite ? (o.heavyScene ? 10500 : 15000) : (o.heavyScene ? 28000 : 42000));
  const blades = new THREE.InstancedMesh(kit.geometry("meadow:blade", meadowBlade), fieldGrass(kit.wind, kit.photoBoost, kit.nightMode), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const tint = new THREE.Color(), ref = new THREE.Color("#5f8a3c");
  let n = 0;
  for (let i = 0; i < count; i++) {
    // 3 seamless overlapping bands: lush foreground/midground -> full rolling meadow -> far hillside grass under the trees!
    const u = i / Math.max(1, count);
    const a = rnd() * Math.PI * 2;
    const band1End = 4.4 * S + CLEAR * 0.45;
    const band2End = 10.8 * S + CLEAR * 0.35;
    const band3End = 17.5 * S;
    let r: number;
    if (u < 0.48) {
      r = CLEAR + (band1End - CLEAR) * Math.sqrt(rnd());
    } else if (u < 0.82) {
      r = band1End * 0.85 + (band2End - band1End * 0.85) * Math.sqrt(rnd());
    } else {
      r = band2End * 0.88 + (band3End - band2End * 0.88) * Math.pow(rnd(), 1.15);
    }
    at.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    const path = pathAt(at.x, at.z);
    if (path > 0.10) continue;
    const h = heightAt(at.x, at.z);
    if (onShore(at.x, at.z, h)) continue;
    // Around a lone centerpiece oak tree, keep a soft trimmed halo right over the flared oak roots so the roots show cleanly!
    const rootDist = o.noTrees && o.denseFlowers ? Math.hypot(at.x, at.z + 0.45) : 99;
    if (rootDist < 0.88) continue;
    at.y = h - 0.01;
    const wide = fbm(at.x * 0.16, at.z * 0.16), small = fbm(at.x * 0.55 + 7, at.z * 0.55 + 3, 3);
    const distFade = 1 - smooth(r, band2End * 0.85, band3End * 1.02) * 0.55;
    const rootTaper = o.noTrees && o.denseFlowers ? smooth(rootDist, 0.88, 1.80) * 0.68 + 0.32 : 1;
    const tall = (0.68 + 0.48 * smooth(0.56 - wide, -0.1, 0.26) - 0.14 * smooth(small, 0.56, 0.78) + rnd() * 0.24)
      * distFade * (1 - path * 3.2) * Math.sqrt(S) * (o.noTrees && o.denseFlowers ? 0.58 * rootTaper : 1);
    // Keep foreground blades slightly fuller & gently leaning naturally
    q.setFromEuler(e.set((rnd() - 0.5) * 0.38, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.38));
    const wScale = (0.68 + rnd() * 0.28) * Math.sqrt(S) * (1 + smooth(r, band1End, band3End) * 0.45) * (o.heavyScene ? 1.12 : 1);
    blades.setMatrixAt(n, m.compose(at, q, sc.set(wScale, Math.max(0.08, tall), wScale)));
    grassAt(at.x, at.z, tint);
    tint.r /= ref.r; tint.g /= ref.g; tint.b /= ref.b;
    blades.setColorAt(n++, tint.multiplyScalar(0.88 + rnd() * 0.24));
  }
  blades.count = n;
  // Terrain underneath catches crisp soft shadows; skipping shadow-map sampling on 46,000 thin moving blades eliminates shadow-texel crawl/flicker!
  blades.receiveShadow = false; blades.userData.noAO = true; blades.frustumCulled = false;
  if (n) group.add(blades); else blades.dispose();

  // Wildflowers in drifts — or, for a pure field of dandelions, hundreds of luminous feathered swaying dandelion puffballs all the way to the hills.
  const scatterFieldDandelions = (want: number, tintHex: string, minR: number, maxSpan: number, fbmMin: number, scaleMin: number, scaleSpan: number) => {
    const stemGeo = kit.geometry("field:dandelion:stem", () => distantDandelionStemGeometry());
    const puffGeo = kit.geometry("field:dandelion:puff", () => distantDandelionPuffGeometry());
    const puffMat = createDistantDandelionPuffMaterial(kit.wind, kit.pappusFeather, tintHex, o.night, o.sunset);
    const stems = new THREE.InstancedMesh(stemGeo, fieldGrass(kit.wind), want);
    const puffs = new THREE.InstancedMesh(puffGeo, puffMat, want);
    let placed = 0;
    for (let tries = 0; placed < want && tries < want * 10; tries++) {
      const a = rnd() * Math.PI * 2, r = minR + Math.pow(rnd(), 0.88) * maxSpan * S;
      at.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      // Keep low-poly distant puffs out of the immediate foreground camera wedge so only full-detail 3D hero dandelions appear close to the lens!
      if (CLEAR > 0 && at.z > 0.35 && r < CLEAR + 3.4) continue;
      if (fbm(at.x * 0.28 + 11, at.z * 0.28 - 5, 3) < fbmMin || !free(at.x, at.z)) continue;
      at.y = heightAt(at.x, at.z);
      q.setFromEuler(e.set((rnd() - 0.5) * 0.22, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.22));
      const s = (scaleMin + rnd() * scaleSpan) * Math.sqrt(S);
      m.compose(at, q, sc.set(s, s * (0.85 + rnd() * 0.5), s));
      stems.setMatrixAt(placed, m);
      puffs.setMatrixAt(placed, m);
      placed++;
    }
    stems.count = puffs.count = placed;
    stems.receiveShadow = true;
    stems.userData.noAO = puffs.userData.noAO = true;
    puffs.userData.quietInk = true;
    stems.frustumCulled = puffs.frustumCulled = false;
    puffs.renderOrder = 1;
    if (placed) group.add(stems, puffs);
    else { stems.dispose(); puffs.dispose(); puffMat.dispose(); }
  };

  if (o.dandelionsOnly) {
    // Endless dense dandelion sea: works on lush summer meadows AND snow-covered winter fields under snowflakes & aurora!
    scatterFieldDandelions(o.lite ? 1150 : 2800, o.dandelionTint ?? "#ffffff", Math.max(1.15, CLEAR - 0.05), 14.5, 0.2, 0.72, 0.72);
  } else if (o.noWildflowers) {
    // Clean meadow / snowy hillside behind a single hero dandelion (at night or aurora, a sparse dreamy drift of far-off backlit puffs).
    if (o.night && o.dandelionTint) {
      scatterFieldDandelions(o.lite ? 120 : 260, o.dandelionTint, Math.max(2.6, CLEAR + 1.0), 10.5, 0.52, 0.56, 0.48);
    }
  } else if (!o.snow || o.winterFlowers || o.denseFlowers) {
    const kinds: [string, string, number][] = o.flowerPalette?.length
      ? o.flowerPalette
      : o.winterFlowers
      ? [["#dc2d44", "#ffd54f", 1.15], ["#f7faff", "#ffd866", 1.0], ["#f2c144", "#d98218", 0.72], ["#ef8da8", "#ffe4ec", 0.68], ["#a99be6", "#f4e18e", 0.55]]
      : [["#f3efe6", "#e2b21f", 1], ["#f1c232", "#c98a18", 0.8], ["#e898b4", "#f4d6e0", 0.6], ["#a596dc", "#e9d27a", 0.5], ["#d6402c", "#2a1812", 0.45]];
    const total = o.denseFlowers
      ? (o.lite ? (o.heavyScene ? 950 : 1350) : (o.heavyScene ? 2200 : 3200))
      : o.winterFlowers
        ? (o.lite ? (o.heavyScene ? 720 : 950) : (o.heavyScene ? 1600 : 2200))
        : (o.lite ? (o.heavyScene ? 520 : 700) : (o.heavyScene ? 1300 : 1800));
    const weight = kinds.reduce((s, k) => s + k[2], 0);
    const minFlowerR = o.denseFlowers ? Math.max(0.88, CLEAR + 0.1) : o.winterFlowers ? Math.max(2.6, CLEAR + 0.55) : Math.max(0.9, CLEAR + 0.2);
    const maxFlowerSpan = o.denseFlowers ? 14.5 : o.winterFlowers ? 11.5 : 8;
    const fbmCutoff = o.denseFlowers ? 0.24 : o.winterFlowers ? 0.44 : 0.58;
    kinds.forEach(([head, eye, share], kind) => {
      const want = Math.round(total * share / weight);
      const flowers = new THREE.InstancedMesh(kit.geometry(`field:flower:${head}:${eye}`, () => wildflower(new THREE.Color(head), new THREE.Color(eye))), fieldGrass(kit.wind), want);
      let placed = 0;
      for (let tries = 0; placed < want && tries < want * 14; tries++) {
        const a = rnd() * Math.PI * 2, r = minFlowerR + Math.pow(rnd(), 0.85) * maxFlowerSpan * S;
        at.set(Math.sin(a) * r, 0, Math.cos(a) * r);
        // Each kind keeps to its own organic drifts, strictly outside the centerpiece clearing!
        if (fbm(at.x * 0.32 + kind * 13, at.z * 0.32 - kind * 7, 3) < fbmCutoff || !free(at.x, at.z)) continue;
        if (o.winterFlowers && Math.hypot(at.x, at.z) < CLEAR + 0.48) continue;
        at.y = heightAt(at.x, at.z);
        q.setFromEuler(e.set((rnd() - 0.5) * 0.26, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * 0.26));
        const s = (o.denseFlowers ? 0.56 + rnd() * 0.42 : o.winterFlowers ? 0.88 + rnd() * 0.62 : 0.55 + rnd() * 0.45) * Math.sqrt(S);
        flowers.setMatrixAt(placed++, m.compose(at, q, sc.set(s, s * (0.85 + rnd() * 0.5), s)));
      }
      flowers.count = placed;
      flowers.receiveShadow = false; flowers.userData.noAO = true; flowers.frustumCulled = false;
      if (placed) group.add(flowers); else flowers.dispose();
    });
    if (o.dandelionTint && !o.snow) {
      scatterFieldDandelions(o.lite ? 150 : 340, o.dandelionTint, Math.max(1.35, CLEAR + 0.35), 8.2, 0.5, 0.58, 0.44);
    }
  }

  // Trees (trees.ts, grown the way Tidewater grows them): a cherry in blossom near them on the left, a broadleaf tree
  // far off on the right, groves on the hills.
  const trees = treeMaterials(kit.wind);
  const barkColor = new THREE.Color(o.snow ? "#4a3d36" : "#5a4334");
  const leafDeep = new THREE.Color(o.snow ? "#8e9aab" : "#27461f"), leafLit = new THREE.Color(o.snow ? "#eef2f7" : "#8db552");
  // (Placed for the picture: off to the left of them and far off on the right, both more than the view can turn (35°)
  // from straight behind them, so turning never brings a crown up behind a robot's head.)
  const heroes: { x: number; z: number; height: number; kind: TreeKind }[] = o.noTrees
    ? []
    : o.openHorizon
    ? [
      // Panoramic valley / macro aurora overlook: keep the horizon wide open with only tall far-margin silhouette trees
      // so distant trees read naturally huge & far away instead of miniature bonsai trees beside foreground flowers!
      { x: -24.0, z: -22.0, height: 6.4, kind: "leafy" },
      { x: 25.0, z: -21.0, height: 6.8, kind: "leafy" },
    ]
    : (o.dandelionsOnly || o.noWildflowers)
    ? [
      // Distant silhouette treeline: tall & pushed far back so foreground macro dandelions never dwarf the trees!
      { x: -19.5, z: -23.5, height: 6.2, kind: "leafy" },
      { x: -14.8, z: -25.2, height: 5.6, kind: "leafy" },
      { x: 20.5, z: -22.2, height: 6.5, kind: "leafy" },
    ]
    : [
      { x: -4.9, z: -3.1, height: 2.9, kind: o.snow ? "leafy" : "blossom" },
      { x: 13, z: -10, height: 4, kind: "leafy" },
    ];
  heroes.forEach((h, i) => {
    const tree = growTree(h.kind, {
      height: h.height * Math.min(S, 1.5), seed: o.seed + 11 * i, bark: barkColor, deep: leafDeep, lit: leafLit,
      accent: h.kind === "blossom" ? new THREE.Color("#f4a9c0") : undefined,
    });
    const spot = new THREE.Vector3(h.x, 0, h.z);
    // (Out past a scene in the middle, keeping its bearing.)
    const minHeroR = o.winterFlowers ? PATH_CLEAR + 4.4 : PATH_CLEAR + 2.4;
    if (spot.length() < minHeroR) spot.setLength(minHeroR);
    spot.y = heightAt(spot.x, spot.z);
    const yaw = rnd() * Math.PI * 2;
    for (const part of [new THREE.Mesh(tree.bark, trees.bark), new THREE.Mesh(tree.leaves, trees.leaves)]) {
      part.position.copy(spot); part.rotation.y = yaw; part.receiveShadow = true; // (beyond the shadow's reach)
      group.add(part);
    }
  });
  // The groves: one lighter tree, instanced across the hills (never on the path, the shore or the sun's valley, nor on
  // the viewer's side, where a scene framed from farther off would put one at the lens).
  const max = (o.openHorizon || o.noTrees) ? 0 : Math.round((o.lite ? 50 : 110) * (CLEAR ? (o.dandelionsOnly ? 0.9 : 0.6) : 1));
  if (max > 0) {
    const small = growTree("leafy", { height: 2.6, seed: o.seed + 5, detail: 0.6, bark: barkColor, deep: leafDeep, lit: leafLit });
    const groveBark = new THREE.InstancedMesh(small.bark, trees.bark, max), groveLeaves = new THREE.InstancedMesh(small.leaves, trees.leaves, max);
    let planted = 0;
    for (let tries = 0; planted < max && tries < 4000; tries++) {
      const a = rnd() * Math.PI * 2, r = FLAT + (o.dandelionsOnly ? 8.5 : 5.5) + rnd() * 17;
      at.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      const minTurn = o.dandelionsOnly ? 0.34 : 0.62;
      const minFbm = o.dandelionsOnly ? 0.38 : 0.5;
      if (Math.abs(turnOf(at.x, at.z)) < minTurn || shoreOf(at.x, at.z) > 0.05 || pathAt(at.x, at.z) > 0 || (Math.abs(Math.atan2(at.x, at.z)) < 1.25 && r < 26) || fbm(at.x * 0.12 + 50, at.z * 0.12, 3) < minFbm) continue;
      at.y = heightAt(at.x, at.z) - 0.05;
      const s = (0.7 + rnd() * 0.8) * Math.min(S, 1.4);
      m.compose(at, q.setFromAxisAngle(UP, rnd() * Math.PI * 2), sc.set(s, s * (0.85 + rnd() * 0.4), s));
      groveBark.setMatrixAt(planted, m); groveLeaves.setMatrixAt(planted, m);
      groveLeaves.setColorAt(planted++, tint.setRGB(1, 1, 1).multiplyScalar(0.82 + rnd() * 0.3));
    }
    for (const grove of [groveBark, groveLeaves]) { grove.count = planted; grove.receiveShadow = true; group.add(grove); }
  }

  // Clouds (painted scenes) and birds, under an open sky (by day, at dawn and sunset; weather brings its own sky).
  let flock: ReturnType<typeof birds> | undefined;
  if (!o.overcast && !o.night) {
    // (By day white tops over blue-grey shadow; at sunset and dawn the low sun lights them from below, warm.)
    const cloudMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false, emissive: new THREE.Color(o.sky.horizon).multiplyScalar(o.sunset ? 0.5 : 0.25) });
    const lit = new THREE.Color(o.sunset ? o.sky.horizon : "#ffffff").lerp(new THREE.Color("#ffffff"), 0.45);
    const shade = o.sunset ? new THREE.Color(o.sky.glow).lerp(new THREE.Color(o.sky.horizon), 0.5) : new THREE.Color(o.sky.top).lerp(new THREE.Color(o.sky.horizon), 0.35).multiplyScalar(0.8);
    for (let i = 0; i < (o.painted ? 6 : 0); i++) {
      // Spread round the sky ahead, never across the sun itself.
      let turn = (rnd() - 0.5) * 2.4;
      if (Math.abs(turn) < 0.16) turn += Math.sign(turn || 1) * 0.3;
      const d = 40 + rnd() * 8, puff = cloud(rnd, cloudMaterial, lit, shade);
      puff.position.set(Math.sin(sunAngle + turn) * d, 3.4 + (S - 1) * 1.6 + rnd() * 3.4, Math.cos(sunAngle + turn) * d);
      puff.lookAt(0, puff.position.y, 0);
      puff.scale.setScalar(0.9 + rnd() * 0.7);
      group.add(puff);
    }
    flock = birds(rnd, o, ahead, left, CLEAR, S);
    flock.update(0);
    group.add(flock.object);
  }

  // A starry night (painted scenes only: big soft paint-dab stars so they survive the oil/gouache pass; non-painted skies already have crisp shader stars!).
  if (o.night && !o.overcast && o.painted) {
    const dot = paint(64, (g, s) => {
      const glow = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(0.25, "rgba(255,255,255,0.85)"); glow.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = glow; g.fillRect(0, 0, s, s);
    });
    const spots: number[] = [], tints: number[] = [], warm = new THREE.Color("#fff1c9"), cool = new THREE.Color("#d8e4ff"), tone = new THREE.Color();
    for (let i = 0; i < 320; i++) {
      const turn = (rnd() - 0.5) * Math.PI * 2, up = 0.05 + Math.pow(rnd(), 1.8) * 0.45; // (thick low in the sky, where the view looks)
      if (Math.abs(turn) < 0.22 && up < 0.2) continue; // (none in the moon's glow)
      const d = 46;
      spots.push(Math.sin(sunAngle + turn) * Math.cos(up) * d, Math.sin(up) * d, Math.cos(sunAngle + turn) * Math.cos(up) * d);
      tone.copy(cool).lerp(warm, rnd()).multiplyScalar(0.8 + rnd() * 0.9);
      tints.push(tone.r, tone.g, tone.b);
    }
    const sky = new THREE.BufferGeometry();
    sky.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    sky.setAttribute("color", new THREE.Float32BufferAttribute(tints, 3));
    const starMaterial = new THREE.PointsMaterial({ map: dot, size: o.lite ? 11 : 15, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    starMaterial.userData.own = true;
    const stars = new THREE.Points(sky, starMaterial);
    stars.userData.noAO = true; stars.renderOrder = -0.5;
    group.add(stars);
  }

  return {
    object: group, indoor: false, land: true, ground: o.snow ? (o.night ? "#5c6d8c" : "#dce5f2") : (o.night ? "#1b2b24" : `#${mid.getHexString()}`), // (the light bounced off the meadow or snow)
    groundDrop: 0, key: new THREE.Vector3(3.5, 6, 5),
    update(t) { kit.wind.value = t; flock?.update(t); },
  };
}
