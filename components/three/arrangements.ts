// Turns a FlowerSpec into a staged arrangement: a hand-tied bouquet, a glass vase, a pond, or a single stem.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { castPlaces, standAside, colorFor, heldColor, mix, themeColor, toneFor, type ColorName, type FlowerForm, type FlowerKind, type FlowerSpec, type Robot, type Surface, type Tone } from "@/lib/flower-spec";
import {
  crinkleTexture, leafTexture, marbleTexture, paint, paperTexture, petalGeometry, petalRelief, petalTexture, printTexture, stemRelief, stemTexture,
  random, ribbonGeometry, roseLeafGeometry, toothedLeafGeometry, twineTexture, type Print,
} from "./flora";
import { budGeometry, daisyDiscRelief, daisyDiscTexture, flowerHead, FLOATING_BLOSSOMS, formScale, HERO_ROSE, headScale, headVariants, stemWeight, heartLeafGeometry, lilyPadTexture, seedHeadRelief, seedHeadTexture, strapLeafGeometry, waterNormal, type FlowerHead, type HeadPart } from "./heads";
import { droplets, lilyPadGeometry, lilyPadSurface, shoreline, waterSurface } from "./water";
import { moonPond } from "./moonpond";
import { drench, reef } from "./undersea";
import { photoBouquet } from "./photo-bouquet";
import { coneCup } from "./cone-cup";
import { flowerBox } from "./flower-box";
import { christmasGift } from "./christmas";
import type { CollageScene } from "./collage";
import type { ShownPhoto } from "@/lib/collage";

export type Arrangement = {
  group: THREE.Group;
  /** Lowest point in local space; the world sets it on, or just above, the floor. */
  base: number;
  floats: boolean;
  pedestal: boolean;
  /** Where the camera settles, measured from the floor. */
  /** radius is the half-width the camera must always fit, whatever the canvas shape. */
  view: { above: number; distance: number; elevation: number; radius: number };
  /** Flowers that bloom in one by one when the arrangement appears. */
  blooms: THREE.Object3D[];
  accent: Tone;
  /** Called every frame; `camera` is the one looking at it. */
  animate?: (t: number, camera?: THREE.Camera) => void;
  /** Open water in local space, for rain splashes, koi and floating flowers. */
  water?: { y: number; radius: number; x: number; z: number };
  /** Local places where a toad can sit, and the best perch for a bird. Floating arrangements leave spots empty. */
  spots: THREE.Vector3[];
  top: THREE.Vector3;
  /** Solid ground at the front where a pair of characters can stand. Without it they stand on the floor. */
  stage?: THREE.Vector3;
  setSun?: (direction: THREE.Vector3, color: THREE.Color) => void;
  setRipple?: (strength: number) => void;
  /**
   * Its real outline, given rather than measured, for arrangements whose shapes are made on the graphics card (the
   * moonlit pond's petals), where measuring the geometry would find only flat squares. In world units from the floor.
   */
  frame?: { top: number; minX: number; maxX: number; front: number };
  /** How far the camera looks down on it (radians), instead of the usual eye level. */
  pitch?: number;
  /** Stood in a photo studio: the plain wall's color behind it (it stands on the studio floor, no stand under it). */
  studio?: string;
  /** Set down in a real place (a table, the bed, a picnic blanket…): it rests on that, no stand under it. */
  surface?: Surface;
  /** Lit by its own shaders: the ambient-occlusion pass has nothing to add, so it's skipped. */
  noAO?: true;
  /** Its own glow (bloom) settings. */
  glow?: { strength: number; radius: number; threshold: number };
  /**
   * An opening of its own (a bud that blooms). It waits for open(): the world calls it when tapped, or after a moment.
   * fast: a quicker opening, for previews. settle(): fully open at once (no motion). replay(): folds and opens again.
   */
  bloom?: { open(fast: boolean): void; waiting(): boolean; replay(): void; settle(): void };
  /** Shows the photos its own way (instead of the collage beside the flowers), inside the arrangement. */
  memories?: (photos: ShownPhoto[], narrow: boolean) => CollageScene;
};

/** The ribbon a florist would tie on each color of flower when none is asked for. */
const themeRibbons: Record<Exclude<ColorName, "white">, string> = {
  red: "#7c1023", pink: "#d0577f", lavender: "#6f4fa0", blue: "#1d3765", yellow: "#c98a12", orange: "#b9531d",
};

/* ---------- Shared materials and geometry, reused across rebuilds ---------- */

/**
 * Light through a thin leaf or petal: where the sun (or moon) is behind it, it glows with its own color, brightest
 * looking toward the light, the way a backlit petal or leaf lights up. Added to the material's shading; the shadow it
 * stands in still dims it, through the ambient light it already has.
 */
function translucent<M extends THREE.MeshStandardMaterial>(material: M, strength: number) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 toLight = directionalLights[ 0 ].direction;
        float behind = saturate( dot( -geometryNormal, toLight ) );
        float facing = pow( saturate( dot( -geometryViewDir, toLight ) ), 3.0 );
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * behind * ( 0.25 + 0.75 * facing ) * ${strength.toFixed(3)};
      }
      #endif`);
  };
  material.customProgramCacheKey = () => `translucent:${strength}`;
  return material;
}

/** Value noise and fractal noise in 3D, for surfaces drawn on the graphics card (stone grain, ground patches). */
export const NOISE_GLSL = /* glsl */`
  float nHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nHash(i), nHash(i + vec3(1,0,0)), f.x), mix(nHash(i + vec3(0,1,0)), nHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(nHash(i + vec3(0,0,1)), nHash(i + vec3(1,0,1)), f.x), mix(nHash(i + vec3(0,1,1)), nHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

/**
 * Bumps a surface by a height drawn in the shader (`h`, any expression), the way a bump map does: from how fast the height
 * changes across the screen, so it needs no map and no extra geometry.
 */
const BUMP_GLSL = (h: string, strength: number) => /* glsl */`
  {
    float bumpH = ${h};
    vec3 dpx = dFdx( -vViewPosition ), dpy = dFdy( -vViewPosition );
    float dhx = dFdx( bumpH ), dhy = dFdy( bumpH );
    vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx );
    float det = dot( dpx, r1 );
    vec3 grad = sign( det ) * ( dhx * r1 + dhy * r2 );
    normal = normalize( abs( det ) * normal - grad * ${strength.toFixed(3)} );
  }`;

/**
 * Real stone, at any distance: fine grain and pitting that catch the light (bumped in the shader), soft darker hollows,
 * a warmer and cooler mottle, a speckle of minerals and pale lichen in spots, all fixed to the rock so they turn with it.
 */
function stoneSkin(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRockP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRockP = transformed;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRockP;\n${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float grain = fbm3( vRockP * 5.0 ), hollow = smoothstep( 0.42, 0.25, fbm3( vRockP * 2.4 + 4.0 ) );
        float speck = smoothstep( 0.8, 0.9, vnoise3( vRockP * 70.0 ) ), lichen = smoothstep( 0.66, 0.72, fbm3( vRockP * 7.0 + 9.0 ) );
        diffuseColor.rgb *= ( 0.8 + 0.4 * grain - 0.22 * hollow + 0.06 * speck ) * mix( vec3( 1.0 ), vec3( 1.06, 1.0, 0.92 ), fbm3( vRockP * 1.3 + 2.0 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.74, 0.76, 0.64 ), lichen * 0.22 );`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${BUMP_GLSL("fbm3( vRockP * 9.0 ) * 0.6 + fbm3( vRockP * 26.0 ) * 0.25 + fbm3( vRockP * 2.4 + 4.0 ) * 0.5", 0.016)}`);
  };
  material.customProgramCacheKey = () => "stone-skin";
  return material;
}

/**
 * Living ground: wide patches of lusher and drier, sun-faded grass across it, and a fine mottle close up, laid in world
 * space so the patches run on across the land.
 */
export function groundSkin<M extends THREE.MeshStandardMaterial>(material: M, amount: { value: number } = { value: 1 }) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uPatchy = amount;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGroundP;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGroundP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uPatchy;\nvarying vec3 vGroundP;\n${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if ( uPatchy > 0.0 ) {
          float wide = fbm3( vec3( vGroundP.xz * 0.22, 1.0 ) ), dry = smoothstep( 0.5, 0.75, fbm3( vec3( vGroundP.xz * 0.5, 7.0 ) ) );
          float fine = vnoise3( vec3( vGroundP.xz * 9.0, 3.0 ) );
          vec3 patched = diffuseColor.rgb * ( 0.8 + 0.4 * wide ) * ( 0.92 + 0.16 * fine );
          patched = mix( patched, patched * vec3( 1.25, 1.12, 0.62 ), dry * 0.4 );
          diffuseColor.rgb = mix( diffuseColor.rgb, patched, uPatchy );
        }`);
  };
  material.customProgramCacheKey = () => "ground-skin";
  return material;
}

/**
 * Clear water: see-through in the middle (the petal shows through it), the sky's reflection gathering toward its rim,
 * and a hard bright highlight where it catches the sun. Its opacity is drawn from what it reflects, not set flat, so a
 * drop reads as water rather than as a white fleck.
 */
function waterDrop() {
  const material = new THREE.MeshPhysicalMaterial({ color: "#3a444e", roughness: 0.03, metalness: 0, ior: 1.33, clearcoat: 1, clearcoatRoughness: 0, transparent: true, depthWrite: false, envMapIntensity: 3.2 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float rim = 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) );
      float shine = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b );
      gl_FragColor = vec4( outgoingLight + vec3( 0.06 ), clamp( 0.18 + pow( rim, 1.1 ) * 0.85 + smoothstep( 0.3, 0.9, shine ), 0.0, 1.0 ) );`);
  };
  material.customProgramCacheKey = () => "water-drop";
  return material;
}

/**
 * Dew on a flower: a few clear drops on the parts of its petals that face up, where water settles, each a little flattened
 * dome sitting on the petal. Laid in the flower's own space, so they grow in with it and sway with it.
 */
function bedew(bloom: THREE.Object3D, drop: THREE.BufferGeometry, material: THREE.Material, rnd: () => number, count: number) {
  bloom.updateMatrixWorld(true);
  const toBloom = new THREE.Matrix4().copy(bloom.matrixWorld).invert();
  const bloomScale = new THREE.Vector3().setFromMatrixScale(bloom.matrixWorld).x || 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), at = new THREE.Vector3();
  const places: { at: THREE.Vector3; n: THREE.Vector3 }[] = [];
  bloom.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !(mesh.material as THREE.Material).userData?.petal) return;
    const pos = mesh.geometry.attributes.position, index = mesh.geometry.index;
    const tris = (index ? index.count : pos.count) / 3;
    for (let k = 0; k < 40; k++) {
      const t = Math.floor(rnd() * tris) * 3;
      const [i0, i1, i2] = index ? [index.getX(t), index.getX(t + 1), index.getX(t + 2)] : [t, t + 1, t + 2];
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      n.subVectors(c, b).cross(at.subVectors(a, b)).normalize();
      if (n.y < 0) n.negate(); // (whichever side faces up holds the water)
      if (n.y < 0.55) continue;
      const u = rnd(), v = rnd() * (1 - u);
      places.push({ at: a.clone().multiplyScalar(u).addScaledVector(b, v).addScaledVector(c, 1 - u - v), n: n.clone() });
    }
  });
  if (!places.length) return;
  const drops = new THREE.InstancedMesh(drop, material, Math.min(count, places.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < drops.count; i++) {
    const { at: p, n: normal } = places[Math.floor(rnd() * places.length)];
    // (Sized to the flower: a drop is a few percent of a petal's length, on a big rose head or a small daisy alike.)
    const r = (0.03 + rnd() * 0.035) * bloomScale;
    q.setFromUnitVectors(up, normal);
    m.compose(p.addScaledVector(normal, r * 0.15), q, size.set(r, r * 0.6, r)).premultiply(toBloom);
    drops.setMatrixAt(i, m);
  }
  drops.userData.noAO = true; // (too small to shade, and see-through)
  bloom.add(drops);
}

export function createKit() {
  const owned = new Set<THREE.Material>();
  const keep = <M extends THREE.Material>(m: M) => { owned.add(m); return m; };
  const cached = new Map<string, THREE.BufferGeometry>();
  const heads = new Map<string, FlowerHead>();
  const petals = new Map<string, THREE.MeshPhysicalMaterial>();
  const textures = {
    leaf: leafTexture(), paper: paperTexture(), relief: petalRelief(), marble: marbleTexture(),
    water: waterNormal(), pad: lilyPadTexture(), seeds: seedHeadTexture(), seedsRelief: seedHeadRelief(),
    daisy: daisyDiscTexture(), daisyRelief: daisyDiscRelief(), stem: stemTexture(), stemRelief: stemRelief(),
    crinkle: crinkleTexture(), twine: twineTexture(),
  };
  textures.water.repeat.set(3, 3);
  Object.values(textures).forEach(t => { t.userData.shared = true; });
  const falls = fallsTexture(); falls.userData.shared = true;
  const padSurface = lilyPadSurface(); padSurface.userData.shared = true;
  const grassMap = grassTexture(); grassMap.userData.shared = true;
  const petalMaps: THREE.Texture[] = [];
  const wind = { value: 0 };

  // (Leaves let the light through too, a little: a backlit leaf glows yellow-green.)
  const green = keep(translucent(new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: textures.leaf, vertexColors: true, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.45, side: THREE.DoubleSide }), 0.35));
  // A living stem: lengthwise ridges in greens, a little bump, and the faint gloss of a fresh stalk.
  const stemSkin = keep(new THREE.MeshPhysicalMaterial({
    color: "#ffffff", map: textures.stem, bumpMap: textures.stemRelief, bumpScale: 0.55, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.5,
  }));
  const parts: Record<Exclude<HeadPart, "petal">, THREE.Material> = {
    green, stem: stemSkin,
    // A tree's flowering branch: grey-brown bark, a little rough, never the green of a fresh stalk.
    bark: keep(new THREE.MeshStandardMaterial({ color: "#6d5444", bumpMap: textures.stemRelief, bumpScale: 0.9, roughness: 0.88 })),
    pod: keep(new THREE.MeshStandardMaterial({ color: "#c2c96d", roughness: 0.6 })),
    stamen: keep(new THREE.MeshStandardMaterial({ color: "#f0c64a", roughness: 0.5 })),
    anther: keep(new THREE.MeshStandardMaterial({ color: "#93451a", roughness: 0.7 })),
    // Florets read as raised and individual thanks to the relief map.
    disc: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", map: textures.seeds, bumpMap: textures.seedsRelief, bumpScale: 2.2, roughness: 0.82 })),
    center: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", map: textures.daisy, bumpMap: textures.daisyRelief, bumpScale: 1.6, roughness: 0.7 })),
  };
  const satin = keep(new THREE.MeshPhysicalMaterial({
    color: "#1d3765", roughness: 0.32, sheen: 1, sheenColor: new THREE.Color("#9fb9ee"), sheenRoughness: 0.28,
    clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide,
  }));
  const paper = (color: string, opacity: number) => keep(new THREE.MeshPhysicalMaterial({
    color, map: textures.paper, roughness: 0.85, sheen: 0.5, sheenColor: new THREE.Color("#ffffff"),
    side: THREE.DoubleSide, transparent: opacity < 1, opacity,
  }));

  return {
    owns: (material: THREE.Material) => owned.has(material),
    green, satin,
    /** Wrapping paper in any color, made for one bouquet (freed with it). Dark papers shine a little less. */
    paperOf(color: string) {
      const dark = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
      return new THREE.MeshPhysicalMaterial({ color, map: textures.paper, roughness: 0.85, sheen: dark ? 0.25 : 0.5, sheenColor: new THREE.Color("#ffffff"), side: THREE.DoubleSide });
    },
    /**
     * Printed wrapping paper (gingham, plaid, polka dots, stripes), made for one bouquet (freed with it, print and all).
     * `tile`: how many prints fit across and along a sheet, so checks and dots stay round and the same size on any sheet.
     */
    printedPaper(print: Print, ink: string, ground: string | undefined, accent: string | undefined, tile: [number, number]) {
      const map = printTexture(print, ink, ground, accent);
      map.repeat.set(tile[0], tile[1]);
      return new THREE.MeshPhysicalMaterial({ color: "#ffffff", map, roughness: 0.82, sheen: 0.45, sheenColor: new THREE.Color("#ffffff"), side: THREE.DoubleSide });
    },
    /**
     * A see-through florist's film in a color (white for none). frosted: milky, matte, the stems a soft shadow through it.
     * clear: glossy cellophane, nearly invisible but for its crinkles catching the light. Drawn back to front (the sheets'
     * renderOrder), each sheet blending over the ones behind it.
     */
    filmOf(kind: "frosted" | "clear", color: string) {
      return kind === "frosted"
        ? new THREE.MeshPhysicalMaterial({
          color, map: textures.paper, roughness: 0.78, sheen: 0.7, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.5,
          transparent: true, opacity: 0.68, side: THREE.DoubleSide, emissive: new THREE.Color(color), emissiveIntensity: 0.08,
        })
        : new THREE.MeshPhysicalMaterial({
          color, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, bumpMap: textures.crinkle, bumpScale: 2.2,
          transparent: true, opacity: 0.26, depthWrite: false, envMapIntensity: 2.4, side: THREE.DoubleSide, iridescence: 0.25, iridescenceIOR: 1.3,
        });
    },
    /** Twine (natural jute, or the color asked for), its twisted plies running along it. */
    twineOf(color: string) {
      return new THREE.MeshStandardMaterial({ color, map: textures.twine, roughness: 0.95 });
    },
    /** A eucalyptus leaf's dusty silver-green: a bloom on the leaf, matte, a little blue. */
    eucalyptus: keep(new THREE.MeshPhysicalMaterial({ color: "#93ab9f", roughness: 0.72, sheen: 0.6, sheenColor: new THREE.Color("#dfe9e4"), sheenRoughness: 0.5, side: THREE.DoubleSide })),
    /** A satin ribbon in any color, made for one bouquet; gold, silver and the like shine like metal. */
    satinOf(color: string, metallic: boolean) {
      return new THREE.MeshPhysicalMaterial({
        color, roughness: metallic ? 0.26 : 0.32, metalness: metallic ? 0.75 : 0, sheen: metallic ? 0.3 : 0.45,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.22), sheenRoughness: 0.32,
        clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide,
      });
    },
    stem: stemSkin,
    floret: keep(new THREE.MeshPhysicalMaterial({
      color: "#ffffff", roughness: 0.55, sheen: 0.9, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.35,
      emissive: new THREE.Color("#f5f2eb"), emissiveIntensity: 0.14,
    })),
    // Opaque: a nearly-opaque layer sorts badly against the other sheets and shows streaks.
    paperBlue: paper("#d4e0f1", 1), paperIvory: paper("#f3efe6", 1),
    marble: keep(new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: textures.marble, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.2 })),
    water: keep(new THREE.MeshPhysicalMaterial({
      color: "#2c5c7e", roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, normalMap: textures.water,
      normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.9,
    })),
    bed: keep(new THREE.MeshStandardMaterial({ color: "#123049", roughness: 1 })),
    pad: keep(new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: textures.pad, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3, side: THREE.DoubleSide })),
    // Plain transparency rather than transmission: transmission samples the canvas, which is see-through here.
    glass: keep(Object.assign(new THREE.MeshPhysicalMaterial({ color: "#eaf2ff", roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2.2, side: THREE.DoubleSide }), { userData: { inkGlass: true } })),
    vaseWater: keep(new THREE.MeshPhysicalMaterial({ color: "#9cc3e6", roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false })),
    water_map: textures.water,
    falls_map: falls,
    stone: keep(stoneSkin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))),
    fallsSheet: keep(new THREE.MeshStandardMaterial({ map: falls, color: "#e3eef9", emissive: new THREE.Color("#7fa6d4"), emissiveIntensity: 0.12, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, roughness: 0.15 })),
    foam: keep(new THREE.PointsMaterial({ color: "#ffffff", size: 0.05, transparent: true, opacity: 0.8, depthWrite: false })),
    ground: keep(groundSkin(new THREE.MeshStandardMaterial({ map: grassMap, color: "#ffffff", roughness: 0.95 }))),
    blade: keep(swayingGrass(wind)),
    /** Seconds of wind, shared by every blade of grass; an arrangement's animate() moves it on. */
    wind,
    earth: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })),
    pebble: keep(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.7, clearcoat: 0.25, clearcoatRoughness: 0.45 })),
    cattail: keep(new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.9 })),
    lilyPad: keep(new THREE.MeshPhysicalMaterial({ map: padSurface, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide })),
    /** A drop of dew or rain on a petal: clear water, a bright highlight and the sky in it. */
    dew: keep(waterDrop()),
    petal(tone: Tone) {
      const key = tone.base + tone.body + tone.edge;
      if (!petals.has(key)) {
        const map = petalTexture(tone); petalMaps.push(map);
        // A white or ivory petal glows warm in its folds, where a colored one just deepens: shaded like the others, it
        // turns a dusty grey. Pale petals get a stronger warm glow so their shadows read cream.
        const body = new THREE.Color(tone.body), pale = body.r * 0.3 + body.g * 0.59 + body.b * 0.11 > 0.85;
        // Thin petals let the light through: lit from behind, they glow in their own color.
        const material = translucent(new THREE.MeshPhysicalMaterial({
          color: "#ffffff", map, bumpMap: textures.relief, bumpScale: 0.6, vertexColors: true,
          roughness: 0.6, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(tone.sheen), side: THREE.DoubleSide,
          // A faint glow of the petal's own color: the soft, lit-from-within look of real petals.
          emissive: pale ? new THREE.Color("#fff3dc") : body.clone().lerp(new THREE.Color("#ffffff"), 0.25), emissiveIntensity: pale ? 0.26 : 0.07,
        }), 0.55);
        material.userData.petal = true;
        petals.set(key, keep(material));
      }
      return petals.get(key)!;
    },
    part: (part: Exclude<HeadPart, "petal">) => parts[part],
    head(kind: FlowerKind, variant: number, form?: FlowerForm) {
      const key = `${form ?? kind}:${variant}`;
      if (!heads.has(key)) {
        const head = flowerHead(kind, variant, 101 + variant * 17 + (form ?? kind).length * 31, form);
        head.forEach(p => { p.geometry.userData.cached = true; });
        heads.set(key, head);
      }
      return heads.get(key)!;
    },
    geometry(key: string, make: () => THREE.BufferGeometry) {
      if (!cached.has(key)) { const g = make(); g.userData.cached = true; cached.set(key, g); }
      return cached.get(key)!;
    },
    dispose() {
      cached.forEach(g => g.dispose());
      heads.forEach(h => h.forEach(p => p.geometry.dispose()));
      owned.forEach(m => m.dispose());
      [...Object.values(textures), ...petalMaps, falls, grassMap, padSurface].forEach(t => t.dispose());
    },
  };
}
export type Kit = ReturnType<typeof createKit>;

/**
 * Grass that moves in the wind on the GPU: each blade bends from its root (which stays put) toward its tip, in gusts
 * that roll across the lawn by where the blade stands. Thousands of blades cost one draw and no work per frame.
 */
function swayingGrass(wind: { value: number }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  // Mesh toon inks the flowers, not every blade of a lawn.
  material.userData.quietInk = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = `uniform float uWind;\nvarying vec3 vBlade;\n${shader.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
      vBlade = vec3( 0.0, position.y * 14.0, 0.0 );
      #ifdef USE_INSTANCING
        float bend = position.y * position.y * 18.0;
        vec2 at = instanceMatrix[3].xz;
        float gust = sin(uWind * 1.6 + at.x * 2.3 + at.y * 1.7) + 0.5 * sin(uWind * 2.9 + at.x * 5.1 - at.y * 3.7);
        transformed.x += gust * 0.018 * bend;
        transformed.z += cos(uWind * 1.2 + at.y * 2.1) * 0.012 * bend;
        // Each blade its own shade: by where it grows, some fresher and yellower, some deeper.
        vBlade.x = fract( sin( dot( at, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
        vBlade.z = sin( at.x * 0.9 + 1.3 ) * sin( at.y * 0.7 - 0.4 );
      #endif`);
    shader.fragmentShader = `varying vec3 vBlade;\n${shader.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb *= mix( vec3( 0.82, 0.86, 0.8 ), vec3( 1.12, 1.1, 0.86 ), vBlade.x ) * ( 0.92 + 0.12 * vBlade.z );
      diffuseColor.rgb *= 0.72 + 0.4 * smoothstep( 0.0, 1.0, vBlade.y );`).replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * pow( saturate( dot( -geometryViewDir, directionalLights[ 0 ].direction ) ), 3.0 ) * smoothstep( 0.3, 1.0, vBlade.y ) * 0.5;
      #endif`);
  };
  material.customProgramCacheKey = () => "swaying-grass";
  return material;
}

/**
 * A whole field's grass: the same swaying blades, plus what a field needs. Each blade grows shorter as it nears the
 * camera (a lawn at the viewer's feet), so no blade by the lens looms like a tree, however the scene is turned. Gusts that brighten the
 * blades they pass show the wind rolling across the field. The occlusion pass can't see the sway or the settling, so
 * the blades it draws are kept out of it (noAO).
 */
export function fieldGrass(wind: { value: number }) {
  const material = swayingGrass(wind), sway = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    sway.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("void main() {", "varying float vGust;\nvoid main() {")
      .replace("#include <project_vertex>", `
      vGust = 0.0;
      #ifdef USE_INSTANCING
        {
          vec3 root = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          vec3 middle = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          float near = distance( root, cameraPosition ) / max( distance( middle, cameraPosition ), 0.001 );
          transformed *= mix( 0.3, 1.0, smoothstep( 0.4, 0.85, near ) );
          vec2 at = instanceMatrix[3].xz;
          // (A slow broad wave rolling across the field, the way wind shows on a meadow.)
          vGust = smoothstep( 0.2, 1.0, sin( uWind * 0.9 - at.x * 0.55 + at.y * 0.35 ) * 0.5 + 0.5 + 0.25 * sin( at.x * 1.7 + at.y * 2.3 ) );
        }
      #endif
      #include <project_vertex>`);
    shader.fragmentShader = `varying float vGust;\n${shader.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb *= 1.0 + 0.22 * vGust * smoothstep( 0.2, 1.0, vBlade.y );`);
  };
  material.customProgramCacheKey = () => "field-grass";
  return material;
}

/* ---------- Pieces ---------- */

const UP = new THREE.Vector3(0, 1, 0);

/** Streaks of falling water that tile vertically and scroll. */
function fallsTexture() {
  const rnd = random(61);
  return paint(256, (g, s) => {
    g.fillStyle = "rgba(200,225,250,0.55)"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      const x = rnd() * s, w = 1 + rnd() * 3, alpha = 0.25 + rnd() * 0.6;
      const streak = g.createLinearGradient(0, 0, 0, s);
      streak.addColorStop(0, `rgba(255,255,255,${alpha * 0.4})`); streak.addColorStop(0.5, `rgba(255,255,255,${alpha})`); streak.addColorStop(1, `rgba(255,255,255,${alpha * 0.4})`);
      g.fillStyle = streak; g.fillRect(x, 0, w, s);
    }
  });
}

function grassTexture() {
  const rnd = random(64);
  return paint(256, (g, s) => {
    g.fillStyle = "#4f7a3a"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > 0.5 ? "#6b9a4a55" : "#2f4f2455"; g.fillRect(rnd() * s, rnd() * s, 2, 4); }
  });
}

/** A weathered boulder: a displaced icosahedron, mossy where it faces the sky. */
function boulder(kit: Kit, seed: number) {
  return kit.geometry(`rock:${seed % 6}`, () => {
    const raw = new THREE.IcosahedronGeometry(1, 4); raw.deleteAttribute("normal"); raw.deleteAttribute("uv");
    const g = mergeVertices(raw); raw.dispose(); // icospheres arrive unwelded; welding is what lets them shade smoothly
    const p = g.attributes.position, v = new THREE.Vector3(), rnd = random(seed % 6 + 3);
    const k = [rnd() * 9, rnd() * 9, rnd() * 9];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + 0.18 * Math.sin(v.x * 3 + k[0]) * Math.sin(v.y * 4 + k[1]) + 0.08 * Math.sin(v.z * 7 + k[2])
        + 0.035 * Math.sin(v.x * 13 + v.z * 5 + k[1]) * Math.sin(v.y * 11 + k[2]));
      p.setXYZ(i, v.x, v.y * 0.75, v.z);
    }
    g.computeVertexNormals();
    const n = g.attributes.normal, colors: number[] = [], stone = new THREE.Color("#7c8597"), moss = new THREE.Color("#5f7a43"), c = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      const grain = 0.82 + 0.18 * Math.sin(p.getX(i) * 23) * Math.sin(p.getZ(i) * 19) + rnd() * 0.08;
      c.copy(stone).lerp(moss, THREE.MathUtils.smoothstep(n.getY(i), 0.5, 0.85)).multiplyScalar(grain);
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  });
}
const onCap = (polar: number, azimuth: number) =>
  new THREE.Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth));

/* ---------- Room: measuring what is placed, so nothing grows into anything else ---------- */

const measureBox = new THREE.Box3();
/** The real box around an object at its current scale and turn (its position aside), from its geometry. */
function boundsOf(object: THREE.Object3D) {
  const at = object.position.clone();
  object.position.set(0, 0, 0);
  object.updateMatrixWorld(true);
  const box = measureBox.setFromObject(object).clone();
  object.position.copy(at);
  object.updateMatrixWorld(true);
  return box;
}
/** How far a flower head reaches out sideways. Boxes overstate a round, tilted head, so a little is taken off. */
function footprint(object: THREE.Object3D) {
  const box = boundsOf(object);
  return (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2) * 0.8;
}
/** How far a head reaches in any direction: for blooms in open air, where a tall cup tilted on a branch swings its height sideways. */
function spanOf(object: THREE.Object3D) {
  const box = boundsOf(object);
  return (Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) / 2) * 0.8;
}
/** Sets a floating head on the water so its lowest petals just touch it, however far they curl down. */
function afloat(head: THREE.Object3D, water: number) {
  return water - Math.min(0, boundsOf(head).min.y) - 0.025;
}
export type Disc = { x: number; z: number; r: number };
/**
 * Picks where a disc of radius `r` goes, from places `propose` offers, so it keeps `spacing` of the combined radius
 * away from every disc already placed (0.62: petals may brush, never bury). If no offer clears everything, the one
 * with the most room wins. Deterministic for a given random stream, so a gift link always regrows the same scene.
 */
function placeApart(r: number, placed: Disc[], propose: () => { x: number; z: number }, spacing = 0.62, tries = 48) {
  let best = propose(), bestGap = -Infinity;
  for (let k = 0; k < tries; k++) {
    const p = k === 0 ? best : propose();
    let gap = Infinity;
    for (const q of placed) gap = Math.min(gap, Math.hypot(p.x - q.x, p.z - q.z) - spacing * (r + q.r));
    if (gap >= 0) return { ...p, clear: true };
    if (gap > bestGap) { best = p; bestGap = gap; }
  }
  return { ...best, clear: false };
}
/**
 * The ground WALL-E and EVE take up around their stage (robots.ts stands him 0.62 to its left, her 0.45 to its right),
 * wider when they dance or spin about. Nothing else may grow or sit there. Empty when neither robot is in the gift.
 */
function robotZone(spec: FlowerSpec, stage: { x: number; z: number }): Disc[] {
  const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species as Robot);
  if (!robots.length) return [];
  // (the snowman, when he's named, stands the same way: castPlaces says where each of them is.)
  const roam = spec.moves?.some(m => ["fly", "spin", "dance", "jump"].includes(m.move)) ? 0.25 : 0;
  const aside = standAside(spec) ?? { x: 0, z: 0 };
  return castPlaces(robots).map(p => ({ x: stage.x + p.x + aside.x, z: stage.z + p.z + aside.z, r: p.r + roam }));
}

/** Of the places offered, the first `count` with `clearance` from every disc (creature spots, the robots' stage). */
function clearSpots(candidates: THREE.Vector3[], taken: Disc[], count: number, clearance = 0.14) {
  const chosen: THREE.Vector3[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    const room = [...taken, ...chosen.map(s => ({ x: s.x, z: s.z, r: 0.12 }))];
    if (room.every(q => Math.hypot(c.x - q.x, c.z - q.z) >= q.r + clearance)) chosen.push(c);
  }
  return chosen;
}

/** A flower head, staged as `kind` (its size and stem), shaped as its own `form` when it has one. */
export function flower(kit: Kit, kind: FlowerKind, tone: Tone, variant: number, form?: FlowerForm) {
  const group = new THREE.Group(), shape = new THREE.Group();
  group.userData.kind = kind;
  // A flowering branch (cherry blossom, jasmine…) is itself stem: its stem runs straight on into it, with no flower base.
  group.userData.branching = form === "blossom" || form === "twig";
  if (form) shape.scale.setScalar(formScale[form]);
  const special = (variant === HERO_ROSE && (kind === "rose" || kind === "peony") && !form) || (variant === FLOATING_BLOSSOMS && (form === "twig" || form === "blossom"));
  const shown = special ? variant : Math.max(0, Math.min(headVariants[kind] - 1, variant));
  for (const { part, geometry } of kit.head(kind, shown, form)) {
    const mesh = new THREE.Mesh(geometry, part === "petal" ? kit.petal(tone) : kit.part(part));
    mesh.castShadow = true; mesh.receiveShadow = part === "petal";
    shape.add(mesh);
  }
  group.add(shape);
  return group;
}

/** Walks the spec's flowers in turn and hands out colors per kind, so "red and colorful" stays mostly red. */
export function picker(spec: FlowerSpec) {
  const seen: Record<string, number> = {};
  return (i: number) => {
    const entry = spec.flowers[i % spec.flowers.length], { kind, form } = entry;
    const nth = (seen[entry.name[0]] = (seen[entry.name[0]] ?? -1) + 1);
    return { kind, form, tone: toneFor(colorFor(spec, kind, nth, entry), spec.shade, kind) };
  };
}

/** The leaf a flower grows up its own stem, and how big: daisy-like flowers get a toothed leaf of their own. */
function stemLeaf(kit: Kit, kind: FlowerKind) {
  if (kind === "daisy" || kind === "peony") return { leaf: kit.geometry("leaf:toothed", () => toothedLeafGeometry()), size: 1.1, strap: false };
  const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
  return { leaf: leafFor(kit, kind), size: strap ? 0.62 : kind === "sunflower" ? 0.85 : 0.72, strap };
}

export function leafFor(kit: Kit, kind: FlowerKind) {
  if (kind === "rose" || kind === "peony" || kind === "daisy") return kit.geometry("leaf:rose", roseLeafGeometry);
  if (kind === "sunflower") return kit.geometry("leaf:heart", () => heartLeafGeometry());
  return kit.geometry("leaf:strap", () => strapLeafGeometry(false));
}

/**
 * A tube along a curve whose radius runs from r0 at its start to r1 at its end, as every real stem and branch narrows
 * toward its tip. Built as a unit tube and then sized ring by ring, so its texture still runs along it.
 */
function taperedTube(curve: THREE.Curve<THREE.Vector3>, segments: number, r0: number, r1: number, radial = 8) {
  const geometry = new THREE.TubeGeometry(curve, segments, 1, radial, false), pos = geometry.attributes.position;
  const ring = new THREE.Vector3(), point = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, ring);
    const r = THREE.MathUtils.lerp(r0, r1, i / segments);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      point.fromBufferAttribute(pos, k).sub(ring).multiplyScalar(r).add(ring);
      pos.setXYZ(k, point.x, point.y, point.z);
    }
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** A stem along `points`, `radius` thick at its first point and `endRadius` at its last. */
function stem(kit: Kit, points: THREE.Vector3[], radius = 0.02, endRadius = radius) {
  const mesh = new THREE.Mesh(taperedTube(new THREE.CatmullRomCurve3(points), 24, radius, endRadius, 7), kit.stem);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Joins a flower head to its stem the way a real flower is joined: the stem's last stretch runs straight along the
 * head's own axis (a tilted sunflower's neck bends to meet it; a bouquet rose's neck points where the rose faces) and
 * ends just inside the head, and a small green receptacle covers the join from every angle. `pose` is where the head
 * stands and how it turns (the head itself, or a stand-in with the same position and rotation, in the stem's space).
 * Returns the stem's last points, from below the neck up into the head, and the receptacle to add beside the head.
 */
function neckOf(kit: Kit, pose: { position: THREE.Vector3; quaternion: THREE.Quaternion; userData?: Record<string, unknown> }, radius: number, length = 0.16) {
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.quaternion).normalize(), base = pose.position;
  const receptacle = new THREE.Mesh(kit.geometry("receptacle", () => {
    const g = new THREE.SphereGeometry(1, 14, 10).scale(1, 1.25, 1);
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(0.85), 3));
    return g;
  }), kit.green);
  receptacle.position.copy(base).addScaledVector(axis, -radius * 0.9);
  receptacle.quaternion.copy(pose.quaternion);
  receptacle.scale.setScalar(radius * 1.55);
  receptacle.castShadow = true;
  receptacle.visible = !pose.userData?.branching; // a flowering branch continues its stem: no swelling between them
  return {
    points: [base.clone().addScaledVector(axis, -length), base.clone().addScaledVector(axis, -length * 0.45), base.clone().addScaledVector(axis, 0.015)],
    receptacle,
  };
}
/** A stand-in for a head that isn't built yet: where it will stand and how it will turn. */
const poseOf = (position: THREE.Vector3, rotationX: number) => ({ position, quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(rotationX, 0, 0)) });

type Pocket = { dir: THREE.Vector3; topR: number; spread: number };

function babysBreath(
  kit: Kit,
  center: THREE.Vector3,
  tie: THREE.Vector3,
  domeR: number,
  pockets: Pocket[],
  flowers: { dir: THREE.Vector3; radius: number }[],
  rnd: () => number,
) {
  const segments: { from: THREE.Vector3; to: THREE.Vector3; r: number }[] = [];
  const blossoms: { pos: THREE.Vector3; dir: THREE.Vector3; scale: number }[] = [];
  const rel = new THREE.Vector3();

  // Pulls a point back toward its own pocket axis if it encroaches on a neighboring flower head,
  // so twigs stay short and tucked in their pocket rather than stretching across petals.
  const keepInPocket = (p: THREE.Vector3, pocketAxis: THREE.Vector3, pad: number) => {
    rel.subVectors(p, center);
    const r = rel.length();
    for (const f of flowers) {
      const proj = rel.dot(f.dir);
      if (proj <= 0) continue;
      const dx = rel.x - f.dir.x * proj, dy = rel.y - f.dir.y * proj, dz = rel.z - f.dir.z * proj;
      const dist = Math.hypot(dx, dy, dz), min = f.radius + pad;
      if (dist < min) {
        const pull = Math.min(0.85, (min - dist) / Math.max(0.02, min));
        rel.lerp(pocketAxis.clone().multiplyScalar(r), pull).normalize().multiplyScalar(r);
      }
    }
    return p.copy(center).add(rel);
  };

  for (const pocket of pockets) {
    const { dir, topR, spread } = pocket;
    const u = new THREE.Vector3(dir.z, 0, -dir.x);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0); else u.normalize();
    const v = new THREE.Vector3().crossVectors(dir, u).normalize();

    // The main stem ends well below the blossom surface so all branching stays hidden underneath the white cloud.
    const fork0 = center.clone().addScaledVector(dir, topR - 0.11);
    const tieSpread = new THREE.Vector3(dir.x, 0, dir.z);
    const tiePt = tie.clone().addScaledVector(tieSpread, 0.024);
    segments.push({ from: tiePt, to: fork0, r: 0.0065 });

    const baseSpin = rnd() * Math.PI * 2;
    const cymes = 6;
    for (let b = 0; b < cymes; b++) {
      const a1 = baseSpin + ((b - 1) / (cymes - 1)) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
      const lat = b === 0 ? 0 : spread * (0.68 + rnd() * 0.32);
      const lift = b === 0 ? topR - 0.022 : topR - 0.034 + (rnd() - 0.5) * 0.012;
      const rawFork1 = center.clone()
        .addScaledVector(dir, lift)
        .addScaledVector(u, Math.cos(a1) * lat)
        .addScaledVector(v, Math.sin(a1) * lat);
      const fork1 = keepInPocket(rawFork1, dir, 0.014);
      segments.push({ from: fork0, to: fork1, r: 0.0034 });

      // Each cyme tip carries a tight 4-blossom cluster (1 central open floret + 3 closely-packed florets/buds)
      // on tiny micro-pedicels so the pocket reads as a soft, billowy white cushion with short stems underneath.
      const subSpin = rnd() * Math.PI * 2;
      for (let t = 0; t < 4; t++) {
        const a2 = subSpin + (t / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
        const subLat = t === 0 ? 0 : 0.016 + rnd() * 0.009;
        const subLift = t === 0 ? 0.028 + rnd() * 0.01 : 0.018 + rnd() * 0.014;
        const rawTip = fork1.clone()
          .addScaledVector(dir, subLift)
          .addScaledVector(u, Math.cos(a2) * subLat)
          .addScaledVector(v, Math.sin(a2) * subLat);
        const tip = keepInPocket(rawTip, dir, 0.008);
        segments.push({ from: fork1, to: tip, r: 0.0022 });
        const blossomScale = t === 0 ? 1.05 + rnd() * 0.24 : t === 3 ? 0.64 + rnd() * 0.18 : 0.84 + rnd() * 0.22;
        blossoms.push({ pos: tip, dir: tip.clone().sub(fork1).normalize(), scale: blossomScale });
      }
    }
  }

  const twigGeo = kit.geometry("sprig:twig", () => {
    const g = new THREE.CylinderGeometry(0.76, 1, 1, 5, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  });
  const floretGeo = kit.geometry("floret", () => {
    const raw = new THREE.IcosahedronGeometry(0.018, 1);
    raw.deleteAttribute("normal"); raw.deleteAttribute("uv");
    const g = mergeVertices(raw); raw.dispose();
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const a = Math.atan2(v.x, v.z), top = THREE.MathUtils.smoothstep(v.y, -0.018, 0.018);
      const lobe = 1 + 0.22 * top * Math.cos(a * 5);
      p.setXYZ(i, v.x * lobe * (0.78 + 0.36 * top), v.y * 0.82 + 0.008, v.z * lobe * (0.78 + 0.36 * top));
    }
    g.computeVertexNormals();
    return g;
  });

  const twigs = new THREE.InstancedMesh(twigGeo, kit.stem, segments.length);
  const florets = new THREE.InstancedMesh(floretGeo, kit.floret, blossoms.length);
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), scale = new THREE.Vector3(), start = new THREE.Vector3(), segDir = new THREE.Vector3();

  segments.forEach((seg, i) => {
    segDir.subVectors(seg.to, seg.from);
    const len = segDir.length();
    if (len < 1e-4) { scale.setScalar(0); twigs.setMatrixAt(i, matrix.compose(seg.from, quat, scale)); return; }
    segDir.divideScalar(len);
    start.copy(seg.from).addScaledVector(segDir, -seg.r * 0.35);
    quat.setFromUnitVectors(UP, segDir);
    scale.set(seg.r, len + seg.r * 0.5, seg.r);
    twigs.setMatrixAt(i, matrix.compose(start, quat, scale));
  });
  blossoms.forEach((b, i) => {
    quat.setFromUnitVectors(UP, b.dir);
    scale.setScalar(b.scale);
    florets.setMatrixAt(i, matrix.compose(b.pos, quat, scale));
  });
  florets.receiveShadow = true;

  void domeR;
  const group = new THREE.Group();
  group.add(twigs, florets);
  return group;
}

/* ---------- Arrangements ---------- */

const TIE_Y = -1.3;

/** One layer of a bouquet's wrapping paper: where it leaves the tie (r0), how far it opens, how much it flares at the top. */
type WrapLayer = { r0: number; open: number; reflex: number; ref: number; inner: boolean; wave?: { amp: number; freq: number } };
/** The ribbon's band, round the gathered paper at the tie: its radius at its bottom and top, and how tall it is. */
const BAND = { bottom: 0.118, top: 0.15, height: 0.1 };

/**
 * A wrap layer's paper `s` along it from the tie: how far out from the stems and how high above the tie, on the flared
 * cone every sheet of the layer shares. It rises at the layer's angle and turns out a little near the top, like paper
 * relaxing open.
 */
function wrapAt(lay: WrapLayer, s: number) {
  const top = THREE.MathUtils.smoothstep(s / lay.ref, 0.55, 1), lift = lay.reflex * lay.ref * top * top + 0.02 * (s * s) / lay.ref;
  return { r: lay.r0 + s * Math.sin(lay.open) + lift * Math.cos(lay.open), y: s * Math.cos(lay.open) - lift * Math.sin(lay.open) };
}

/**
 * One sheet of wrapping paper, the way a florist lays them: wrapped round the stems on its layer's cone, as wide as it
 * is (narrow where it's gathered, widest at the top) and turned to `angle`, with rounded top corners. Sheets are laid in
 * turn, each a hair further out than the one before (`order`), so each lies over the edge of the last and never passes
 * through it (no edge curls out on its own: on a narrow wrap three sheets overlap, and a curled edge would go through
 * the sheet over it). All the paper is gathered in under the ribbon at the tie and opens above it. Soft waves run round the paper by height and
 * angle alone, so sheets lying on each other ripple together.
 */
function paperSheet(lay: WrapLayer, o: { angle: number; order: number; width: number; length: number; tip?: boolean }) {
  // (A layer's ripple: soft and wide by default, deep and close for gathered paper, a whole number of waves round it.
  // Close ripples get more columns, so no two sheets' facets cut a crumple differently and cross.)
  const ripple = lay.wave ?? { amp: 0.03, freq: 5 };
  const su = ripple.freq > 5 ? 72 : 36, sv = 30, pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const stack = o.order * 0.01, neck = (lay.inner ? 0.058 : 0.086) + o.order * 0.004;
  for (let j = 0; j <= sv; j++) {
    // (Rows packed close near the tie, where the paper turns from gathered to open, so it bends smoothly there.)
    const v = Math.pow(j / sv, 1.6);
    for (let i = 0; i <= su; i++) {
      const u = i / su, side = u * 2 - 1;
      // Its outline: rounded at the top, or (`tip`) a square sheet turned corner up, widest two thirds of the way up and
      // narrowing to a point.
      const s = v * o.length * (o.tip ? 1 : 1 - 0.09 * side * side), { r, y } = wrapAt(lay, s);
      const half = o.width * 0.5 * (!o.tip ? 0.22 + 0.78 * Math.pow(Math.sin(v * Math.PI * 0.8), 0.85)
        : v < 0.64 ? 0.22 + 0.78 * Math.pow(Math.sin((v / 0.64) * Math.PI * 0.5), 0.85) : 1 - 0.985 * Math.pow((v - 0.64) / 0.36, 0.9));
      const theta = o.angle + side * Math.min(1.15, half / Math.max(r, 0.06));
      const wave = ripple.amp * y * (Math.sin(theta * ripple.freq + y * 2.3) + (ripple.freq > 5 ? 0.35 * Math.sin(theta * 14 + y * 4.1) : 0))
        * THREE.MathUtils.smoothstep(y, 0.2, 0.9);
      const open = r + stack + wave;
      // Gathered in under the band, then let go above it.
      const height = y - 0.03, release = THREE.MathUtils.smoothstep(height, 0.05, 0.32);
      const radius = THREE.MathUtils.lerp(Math.min(open, neck), open, release);
      pos.push(Math.sin(theta) * radius, TIE_Y + height, Math.cos(theta) * radius);
      // The paper's grain and print gather in toward the tie as the paper does, but only so far: squeezed into the
      // narrow neck all the way, the fibres would bunch into dark streaks.
      uv.push(0.5 + side * 0.5 * (0.45 + 0.55 * (half / (o.width * 0.5))), v);
      const light = 0.6 + 0.4 * THREE.MathUtils.smoothstep(v, 0, 0.6);
      color.push(light, light, light);
    }
  }
  // (Wound so its outside is its front face: the occlusion pass draws front faces only, and would otherwise see through
  // the paper to what's inside it and shade the paper as if it were deep in a crease.)
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The paper carried on down over the stems below the tie: a sleeve tucked up under the ribbon (`top`, its radius there)
 * that falls to `bottomY`, opening to `bottom` (a skirt) or narrowing (the tail of a paper cone), in soft vertical folds
 * (`folds`, how deep). Its print runs on at the outer sheets' size (`tile`), its seam at the back.
 */
function stemSleeve(o: { top: number; bottom: number; bottomY: number; folds: number; tile: [number, number] }) {
  const su = 64, sv = 18, pos: number[] = [], uv: number[] = [], index: number[] = [];
  const topY = TIE_Y - 0.035, depth = topY - o.bottomY;
  for (let j = 0; j <= sv; j++) {
    const t = j / sv, y = topY - depth * t;
    for (let i = 0; i <= su; i++) {
      const theta = Math.PI + (i / su) * Math.PI * 2;
      // Gathered tight under the ribbon, then easing open (or closing in) on the way down, its folds growing with it.
      const fold = o.folds * THREE.MathUtils.smoothstep(t, 0, 0.5) * (Math.sin(theta * 7 + 0.6) * 0.7 + Math.sin(theta * 12 + 2.1) * 0.3);
      const r = THREE.MathUtils.lerp(o.top, o.bottom, Math.pow(t, 0.8)) + fold;
      pos.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      uv.push((i / su) * (Math.PI * 2 * (o.top + o.bottom) * 0.5) / o.tile[0], 1 - (depth * t) / o.tile[1]);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The studio wall behind a bouquet stood in a photo studio: the color asked for, else a soft pastel that sets the flowers
 * off as florists shoot them (pink on powder blue, blue on lilac, red on blush, yellow on mint, orange on peach, lavender on
 * mauve, white on sage).
 */
export function studioWall(spec: FlowerSpec) {
  const said = spec.studio?.color?.hex;
  if (said) return mix(said, "#ffffff", 0.38);
  const theme = themeColor(spec);
  return theme ? { red: "#f4beb6", pink: "#bfd8e6", orange: "#f3bf9d", yellow: "#cfe5c9", blue: "#d5cdef", lavender: "#ead3e0" }[theme]
    : spec.flowers.every((f, i) => colorFor(spec, f.kind, i, f) === "white") ? "#cddcc8" : "#f1dcd6";
}

/**
 * A satin bow: two loops lying back, a knot and two tails, drawn facing +z at the origin. `long`: its tails trail down
 * well past the stems, swaying gently apart (the "long ribbon" a florist leaves to fall from a bridal bouquet).
 */
export function satinBow(kit: Kit, satin: THREE.Material, long = false) {
  const bow = new THREE.Group();
  for (const side of [-1, 1]) {
    // Each loop is drawn in the picture plane with its width running into depth, its far end turned toward the viewer
    // and dipping a little, so it stays in front of the flaring paper.
    const loop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.1, 0.09, 0), new THREE.Vector3(side * 0.24, 0.14, 0),
      new THREE.Vector3(side * 0.33, 0.08, 0), new THREE.Vector3(side * 0.31, -0.02, 0), new THREE.Vector3(side * 0.17, -0.035, 0),
    ], true);
    const loopMesh = new THREE.Mesh(ribbonGeometry(loop, 0.085, new THREE.Vector3(0, 0, 1)), satin);
    loopMesh.rotation.set(0.15, -side * 0.4, -side * 0.18); bow.add(loopMesh);
    const tail = new THREE.CatmullRomCurve3(long ? [
      new THREE.Vector3(0, -0.01, 0.015), new THREE.Vector3(side * 0.06, -0.16, 0.045), new THREE.Vector3(side * 0.13, -0.42, 0.06),
      new THREE.Vector3(side * (side > 0 ? 0.1 : 0.12), -0.72, 0.075), new THREE.Vector3(side * (side > 0 ? 0.2 : 0.17), -1.0, 0.085),
      new THREE.Vector3(side * (side > 0 ? 0.18 : 0.24), -1.22, 0.09),
    ] : [
      new THREE.Vector3(0, -0.01, 0.015), new THREE.Vector3(side * 0.05, -0.14, 0.04), new THREE.Vector3(side * 0.1, -0.29, 0.035), new THREE.Vector3(side * 0.16, -0.41, 0.05),
    ]);
    bow.add(new THREE.Mesh(ribbonGeometry(tail, 0.085, new THREE.Vector3(1, side * 0.3, 0).normalize(), long ? 96 : 40, true), satin));
  }
  const knot = new THREE.Mesh(kit.geometry("knot", () => new THREE.SphereGeometry(0.065, 20, 14)), satin);
  knot.scale.set(0.85, 0.8, 0.6); bow.add(knot);
  bow.traverse(o => { o.castShadow = true; });
  return bow;
}

/**
 * A twine tie: the cord wound three times round the gathered paper (`band`: its radius at the bottom and top of the
 * wrap, and how tall), and a small bow of thin loops with two short tails, each knotted at its end. Drawn round the
 * y axis with the bow facing +z, centered on y = 0.
 */
function twineTie(kit: Kit, material: THREE.Material, band: { bottom: number; top: number; height: number }) {
  const tie = new THREE.Group(), CORD = 0.011;
  const turns = 3, wind = new THREE.CurvePath<THREE.Vector3>();
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96, a = t * turns * Math.PI * 2 + Math.PI / 2, y = (t - 0.5) * band.height * 0.7;
    const r = THREE.MathUtils.lerp(band.bottom, band.top, t * 0.7 + 0.15) + CORD * 0.9;
    points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  wind.add(new THREE.CatmullRomCurve3(points));
  const cord = (curve: THREE.Curve<THREE.Vector3>, segments: number, closed = false) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, CORD, 6, closed), material);
    mesh.castShadow = true; tie.add(mesh); return mesh;
  };
  cord(wind, 240);
  const front = band.top + CORD * 2;
  for (const side of [-1, 1]) {
    const loop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, front), new THREE.Vector3(side * 0.07, 0.06, front + 0.01), new THREE.Vector3(side * 0.17, 0.09, front + 0.02),
      new THREE.Vector3(side * 0.22, 0.04, front + 0.025), new THREE.Vector3(side * 0.19, -0.02, front + 0.02), new THREE.Vector3(side * 0.09, -0.025, front + 0.01),
    ], true);
    cord(loop, 64, true);
    const tail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.01, front + 0.005), new THREE.Vector3(side * 0.04, -0.12, front + 0.03), new THREE.Vector3(side * 0.08, -0.25, front + 0.035),
      new THREE.Vector3(side * 0.1, -0.34, front + 0.04),
    ]);
    cord(tail, 32);
    const knot = new THREE.Mesh(kit.geometry("twine:knot", () => new THREE.SphereGeometry(CORD * 1.9, 10, 8)), material);
    knot.position.copy(tail.getPoint(1)); tie.add(knot);
  }
  const knot = new THREE.Mesh(kit.geometry("twine:bowknot", () => new THREE.SphereGeometry(0.03, 12, 10)), material);
  knot.position.set(0, 0, front + 0.005); knot.scale.set(1.1, 0.8, 0.7); tie.add(knot);
  return tie;
}

/** Natural jute, when twine's color isn't said. */
const JUTE = "#c6a575";

/**
 * The ribbon a florist ties on a colored or printed paper when none is asked for: one that answers the paper rather than
 * repeating it, as the classic pairings go. Pink paper takes a deep green bow, red takes ivory, yellow takes mint, blue
 * takes butter yellow (pale) or cream, lavender a deeper violet, dark papers gold. White and ivory papers keep the bow
 * that goes with the flowers (undefined).
 */
export function ribbonFor(paper: string): { hex: string; metallic: boolean } | undefined {
  const hsl = new THREE.Color(paper).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), h = hsl.h * 360, { s, l } = hsl;
  if (l < 0.24) return { hex: "#c9a24a", metallic: true };
  if (s < 0.16) return l > 0.78 ? undefined : { hex: "#e6aab8", metallic: false };
  if (h >= 330 || h < 14) return { hex: l > 0.6 ? "#3e6a47" : "#fbf7ee", metallic: false };
  if (h < 40) return { hex: s < 0.5 || l > 0.72 ? "#f7f1e4" : "#3d6f8e", metallic: false };
  if (h < 70) return { hex: "#9cd6be", metallic: false };
  if (h < 170) return { hex: l > 0.55 ? "#e3a2b2" : "#f7f1e4", metallic: false };
  if (h < 255) return { hex: l > 0.62 ? "#efce62" : "#f4ead2", metallic: false };
  return { hex: l > 0.6 ? "#6a4b9c" : "#f7f1e4", metallic: false };
}

/** A print's own color when none is named and the flowers have none to lend (white or mixed flowers). */
const printInks: Record<NonNullable<FlowerSpec["pattern"]>, string> = {
  gingham: "#86a77f", plaid: "#9b2c35", polka: "#a8c6e6", stripe: "#86a3cc", frosted: "#ffffff", clear: "#ffffff",
};

/**
 * The hand-tied bouquet's paper and ribbon (the photo bouquet wraps in the same): a named wrapping color outside with a
 * lighter tint of it inside; unnamed, a whisper of the flowers' own color inside, ivory outside, and a ribbon to match.
 * A print (gingham, plaid, polka dots, stripes) dresses the outer sheets, a plain tint of it inside, in the color named or
 * else the flowers' own (pink snapdragons in pink gingham, sunflowers in yellow); a film (frosted, clear) both layers.
 * A colored or printed paper with no ribbon named is tied with the one florists pair with it (`ribbonFor`).
 * `tile`: the outer sheet's size, so a print's checks and dots come out square and the size of real ones.
 */
export function bouquetPapers(spec: FlowerSpec, kit: Kit, tile: [number, number] = [1.38, 1.78]) {
  const theme = themeColor(spec);
  const pattern = spec.pattern;
  // A print without a color named is printed in the flowers' own color, a little softened, as florists match them.
  const film = pattern === "frosted" || pattern === "clear";
  const ink = pattern ? spec.wrap?.hex ?? (theme && !film ? mix(toneFor(theme, "true", "rose").body, "#ffffff", theme === "red" ? 0.05 : 0.12) : printInks[pattern]) : undefined;
  // All-white flowers in white tissue melt together: unless a wrap is named, they're dressed in soft sage, as florists do.
  const allWhite = !spec.wrap && !pattern && !theme && spec.flowers.every((f, i) => colorFor(spec, f.kind, i, f) === "white");
  let inner: THREE.Material, outer: THREE.Material;
  if (film) {
    const tint = ink === "#ffffff" ? "#fbfcfd" : mix(ink!, "#ffffff", pattern === "frosted" ? 0.45 : 0.2);
    outer = kit.filmOf(pattern, tint); inner = kit.filmOf(pattern, pattern === "frosted" ? mix(tint, "#ffffff", 0.4) : tint);
  } else if (pattern) {
    // A print about the size of a real one: gingham checks and stripes a finger wide, dots a fingertip across.
    const across = { gingham: 0.78, plaid: 1.05, polka: 0.86, stripe: 0.95 }[pattern];
    const sheet: [number, number] = [tile[0] / across, tile[1] / across];
    const accent = spec.wrapAccent?.hex;
    outer = pattern === "gingham" ? kit.printedPaper("gingham", ink!, accent ? mix(accent, "#ffffff", 0.55) : undefined, undefined, sheet)
      : pattern === "stripe" ? kit.printedPaper("stripe", ink!, "#fbfaf6", accent, sheet)
      : kit.printedPaper(pattern, ink!, undefined, accent, sheet);
    inner = kit.paperOf(mix(ink!, "#ffffff", pattern === "polka" || pattern === "plaid" ? 0.72 : 0.84));
  } else {
    inner = spec.wrap ? kit.paperOf(mix(spec.wrap.hex, "#ffffff", 0.35)) : allWhite ? kit.paperOf("#e4ead9") : theme ? kit.paperOf(mix(toneFor(theme, "true", "rose").body, "#ffffff", 0.72)) : kit.paperBlue;
    outer = spec.wrap ? kit.paperOf(spec.wrap.hex) : allWhite ? kit.paperOf("#bccab0") : kit.paperIvory;
  }
  const paired = !spec.ribbon && (spec.wrap || (pattern && !film)) ? ribbonFor(spec.wrap?.hex ?? ink!) : undefined;
  const satin = spec.ribbon ? kit.satinOf(spec.ribbon.hex, spec.ribbon.metallic)
    : paired ? kit.satinOf(paired.hex, paired.metallic)
    : theme ? kit.satinOf(themeRibbons[theme], false) : kit.satin;
  return { inner, outer, satin };
}

/**
 * The florist shapes a hand-tied bouquet can be wrapped in, beyond the classic round one (and slim, and laid down): how
 * high its flowers sit (`center`), how big they are and how tight they gather, and its paper, layer by layer, each a ring
 * of `count` sheets on one shared cone (`paperSheet`), so none ever passes through another. `rise`: how much longer the
 * back sheets are than the front ones (the slant of a cone's rim, the tall back of a diamond fold). `tip`: square sheets
 * turned corner up. `sleeve`: the paper carried on down over the stems (`stemSleeve`).
 *  · flared: the Korean wrap, two rings of pointed sheets opening wide round the flowers, their corners turning out.
 *  · diamond: four big square sheets corner up round a plain inner ring, taller behind, the paper down over the stems.
 *  · cone: a petite posy in a narrow paper cone cut on the slant, its stems bunched into the cone's tail.
 *  · gathered: paper wrapped all round and gathered in deep soft crumples just under the flowers, a skirt below the tie.
 */
type ShapeLook = {
  center: number; size: number; gather: number; stemSpread: number;
  layers: { inner: boolean; open: number; r0: number; width: number; length: number; reflex: number; offset: number; count: number; rise: number; tip?: boolean; wave?: { amp: number; freq: number } }[];
  sleeve?: { bottom: number; bottomY: number; folds: number };
};
const shapeLooks: Record<"flared" | "diamond" | "cone" | "gathered", ShapeLook> = {
  flared: {
    center: -0.86, size: 1, gather: 0.96, stemSpread: 0.16,
    layers: [
      { inner: true, open: 0.56, r0: 0.05, width: 1.3, length: 1.74, reflex: 0.05, offset: 0.45, count: 7, rise: 0.22, tip: true },
      { inner: false, open: 0.72, r0: 0.11, width: 1.6, length: 1.98, reflex: 0.12, offset: 0, count: 7, rise: 0.26, tip: true },
    ],
    sleeve: { bottom: 0.21, bottomY: -2.24, folds: 0.012 },
  },
  diamond: {
    center: -0.74, size: 0.95, gather: 0.92, stemSpread: 0.14,
    layers: [
      { inner: true, open: 0.5, r0: 0.05, width: 1.1, length: 1.5, reflex: 0.05, offset: 0.4, count: 6, rise: 0.1 },
      { inner: false, open: 0.56, r0: 0.11, width: 2.05, length: 1.86, reflex: 0.12, offset: Math.PI / 4, count: 4, rise: 0.3, tip: true },
    ],
    sleeve: { bottom: 0.2, bottomY: -2.24, folds: 0.01 },
  },
  cone: {
    center: -1.0, size: 0.86, gather: 0.64, stemSpread: 0.03,
    layers: [
      { inner: true, open: 0.34, r0: 0.05, width: 1.02, length: 1.44, reflex: 0.02, offset: 0.6, count: 5, rise: 0.26 },
      { inner: false, open: 0.4, r0: 0.1, width: 1.5, length: 1.52, reflex: 0.03, offset: 0, count: 3, rise: 0.32 },
    ],
    sleeve: { bottom: 0.085, bottomY: -1.86, folds: 0.004 },
  },
  gathered: {
    center: -0.82, size: 1, gather: 1, stemSpread: 0.16,
    layers: [
      { inner: true, open: 0.56, r0: 0.05, width: 1.25, length: 1.3, reflex: 0.04, offset: 0.45, count: 7, rise: 0.06, wave: { amp: 0.05, freq: 9 } },
      { inner: false, open: 0.68, r0: 0.11, width: 1.42, length: 1.46, reflex: 0.06, offset: 0, count: 7, rise: 0.06, wave: { amp: 0.06, freq: 9 } },
    ],
    sleeve: { bottom: 0.4, bottomY: -2.26, folds: 0.03 },
  },
};

/**
 * The hand-tied bouquet. `backRise`: how much taller its paper stands at the back (the photo bouquet's backdrop): the
 * back sheets grow longer and a little wider at the same angle, so the wrap is the same, only higher behind.
 *
 * Its shape (`spec.wrapShape`, a plain bouquet only): slim gathers the flowers into a narrow crown and the paper stands
 * tall and close round the stems; lying is that slim bouquet laid down on its side on the stand (`laidDown`); the florist
 * shapes (`shapeLooks`) each have their own crown and paper. A sleeve carries the paper on down over the stems. In the
 * studio (`spec.studio`) it stands upright on the floor in front of a plain wall, as a florist photographs one.
 */
export function bouquet(spec: FlowerSpec, kit: Kit, backRise = 0): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec);
  const shape = spec.setting === "bouquet" && !backRise ? spec.wrapShape : undefined;
  // Laid down, it's a slim bouquet on its side: its paper close round the stems, the flowers opening out past it.
  const lying = shape === "lying", slim = shape === "slim" || lying;
  const look = shape && shape !== "slim" && shape !== "lying" ? shapeLooks[shape] : undefined;
  const studio = spec.studio && spec.setting === "bouquet" && !backRise ? studioWall(spec) : undefined;
  // (A slim bouquet's flowers stand higher on longer stems, rising out of its tall paper.)
  const center = new THREE.Vector3(0, look ? look.center : slim ? -0.56 : -0.82, 0), tie = new THREE.Vector3(0, TIE_Y, 0);
  const DOME_R = 1.14;
  const tall = spec.kinds.every(k => k === "tulip" || k === "lily" || k === "lotus");
  const n = spec.count;
  const size = Math.min(0.68, Math.max(0.4, (tall ? 0.52 : 0.45) * Math.sqrt(15 / n))) * (look ? look.size : slim ? 0.8 : 1);
  // A few flowers gather into a tight posy with a smaller wrap; a full bouquet opens wide. A slim one stays narrow.
  const fullness = Math.min(1, 0.58 + 0.42 * Math.sqrt(n / 15));
  const gather = fullness * (look ? look.gather : slim ? 0.8 : 1);
  const blooms: THREE.Object3D[] = [];
  const flowers: { dir: THREE.Vector3; radius: number }[] = [];
  let accent: Tone | undefined;

  // Concentric florist tiers keep the dome round and balanced all the way around 360°,
  // leaving well-defined interstitial channels between blooms for baby's breath cushions.
  const tiers: { count: number; polar: number; offset: number }[] = [];
  if (n <= 4) {
    tiers.push({ count: n, polar: 0.3 * gather, offset: 0.2 });
  } else if (n <= 9) {
    tiers.push(
      { count: 1, polar: 0.02, offset: 0 },
      { count: n - 1, polar: 0.6 * gather, offset: 0.25 },
    );
  } else {
    const c0 = n >= 18 ? 2 : 1;
    const rem = n - c0;
    const c1 = Math.max(3, Math.round(rem * 0.36));
    const c2 = rem - c1;
    tiers.push(
      { count: c0, polar: c0 === 1 ? 0.02 : 0.16 * gather, offset: 0 },
      { count: c1, polar: 0.4 * gather, offset: 0.32 },
      { count: c2, polar: 0.7 * gather, offset: 0 },
    );
  }

  let flowerIdx = 0;
  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti];
    for (let k = 0; k < tier.count; k++) {
      const i = flowerIdx++;
      const baseAz = (k / tier.count) * Math.PI * 2 + tier.offset;
      const polar = tier.count === 1 ? tier.polar : tier.polar + (rnd() - 0.5) * 0.028 * gather;
      const azimuth = baseAz + (rnd() - 0.5) * (0.12 / tier.count);
      const direction = onCap(Math.max(0.01, polar), azimuth);
      const { kind, tone, form } = pick(i);
      accent ??= tone;
      const variant = kind === "rose"
        ? (ti === tiers.length - 1 && k % 2 === 0 ? 0 : 1)
        : polar > 0.78 ? 0 : headVariants[kind] - (rnd() < 0.4 ? 2 : 1);
      const head = flower(kit, kind, tone, variant, form);
      head.position.copy(center).addScaledVector(direction, DOME_R);
      head.quaternion.setFromUnitVectors(UP, direction);
      head.rotateY(rnd() * Math.PI * 2);
      const headScaleVal = size * headScale[kind] * (0.94 + rnd() * 0.1);
      head.scale.setScalar(headScaleVal);
      group.add(head); blooms.push(head);
      flowers.push({ dir: direction.clone(), radius: (kind === "tulip" ? 0.26 : 0.3) * headScaleVal });

      const girth = 0.02 * stemWeight(kind, form), spread = new THREE.Vector3(direction.x, 0, direction.z), joint = neckOf(kit, head, girth, 0.22);
      const [below, , inside] = joint.points;
      group.add(joint.receptacle);
      const foot = look ? look.stemSpread : 0.16; // (a cone's stems stay bunched, to come out of its tail together)
      group.add(stem(kit, [inside, below, below.clone().lerp(tie, 0.5), tie.clone().addScaledVector(spread, 0.03), new THREE.Vector3(spread.x * foot, -2.15, spread.z * foot)], girth * 0.85, girth * 1.1));
    }
  }

  // Build baby's breath pocket cushions in the open valleys between tiers and in a continuous 360° collar around the rim.
  const baseTopR = tall ? 1.24 : 1.18;
  const innerPockets: Pocket[] = [];
  if (tiers.length === 1) {
    innerPockets.push({ dir: onCap(0.02, 0), topR: baseTopR, spread: 0.055 });
  } else if (tiers.length === 2) {
    const outer = tiers[1];
    for (let k = 0; k < outer.count; k++) {
      innerPockets.push({ dir: onCap(0.32 * gather, ((k + 0.5) / outer.count) * Math.PI * 2 + outer.offset), topR: baseTopR, spread: 0.055 });
    }
  } else {
    const mid = tiers[1], outer = tiers[2];
    for (let k = 0; k < mid.count; k++) {
      innerPockets.push({ dir: onCap(0.22 * gather, ((k + 0.5) / mid.count) * Math.PI * 2 + mid.offset), topR: baseTopR + 0.01, spread: 0.052 });
      innerPockets.push({ dir: onCap(0.42 * gather, ((k + 0.5) / mid.count) * Math.PI * 2 + mid.offset), topR: baseTopR, spread: 0.055 });
    }
    for (let k = 0; k < outer.count; k++) {
      innerPockets.push({ dir: onCap(0.56 * gather, ((k + 0.5) / outer.count) * Math.PI * 2 + outer.offset), topR: baseTopR, spread: 0.058 });
    }
  }
  // Relax inner pockets into the exact circumcenters of the channels between neighboring flowers.
  const push = new THREE.Vector3();
  for (let step = 0; step < 8; step++) {
    for (let i = 0; i < innerPockets.length; i++) {
      const d = innerPockets[i].dir;
      push.set(0, 0, 0);
      for (const f of flowers) {
        const ang = d.angleTo(f.dir), minAng = f.radius / DOME_R + 0.08;
        if (ang < minAng && ang > 1e-4) push.addScaledVector(d.clone().sub(f.dir).normalize(), (minAng - ang) * 0.45);
      }
      for (let j = 0; j < innerPockets.length; j++) {
        if (i === j) continue;
        const o = innerPockets[j].dir, ang = d.angleTo(o);
        if (ang < 0.15 && ang > 1e-4) push.addScaledVector(d.clone().sub(o).normalize(), (0.15 - ang) * 0.25);
      }
      d.add(push).normalize();
    }
  }

  const outerTier = tiers[tiers.length - 1];
  const collarPockets: Pocket[] = [];
  for (let k = 0; k < outerTier.count; k++) {
    const az = ((k + 0.5) / outerTier.count) * Math.PI * 2 + outerTier.offset;
    collarPockets.push({ dir: onCap(outerTier.polar + 0.02 * gather, az), topR: baseTopR - 0.01, spread: 0.062 });
  }
  const collarCount = Math.max(14, outerTier.count * 2);
  for (let m = 0; m < collarCount; m++) {
    const az = (m / collarCount) * Math.PI * 2 + outerTier.offset;
    const polar = outerTier.polar + (m % 2 ? 0.09 : 0.12) * gather;
    collarPockets.push({ dir: onCap(polar, az), topR: baseTopR - 0.035, spread: 0.068 });
  }

  // Foliage leaves sit up at crown/collar level, oriented tangentially around the rim so their tips peek naturally out of the baby's breath collar.
  const leaf = leafFor(kit, spec.kinds[0]);
  const leafBaseR = spec.kinds[0] === "tulip" || spec.kinds[0] === "lily" ? 0.78 : spec.kinds[0] === "sunflower" ? 0.88 : 0.82;
  const leafScale = spec.kinds[0] === "tulip" || spec.kinds[0] === "lily" ? 0.42 : 0.48;
  const leafCount = Math.max(10, outerTier.count + 3);
  const xAxis = new THREE.Vector3(), yAxis = new THREE.Vector3(), zAxis = new THREE.Vector3(), leafBasis = new THREE.Matrix4();
  for (let i = 0; i < leafCount; i++) {
    const az = ((i + 0.25) / leafCount) * Math.PI * 2 + (rnd() - 0.5) * 0.1;
    const polar = outerTier.polar + (0.09 + (i % 2) * 0.03) * gather;
    const direction = onCap(polar, az);
    const mesh = new THREE.Mesh(leaf, kit.green);
    mesh.position.copy(center).addScaledVector(direction, leafBaseR);
    xAxis.set(-Math.cos(az), 0, Math.sin(az));
    yAxis.copy(direction);
    zAxis.crossVectors(xAxis, yAxis).normalize();
    xAxis.crossVectors(yAxis, zAxis).normalize();
    mesh.quaternion.setFromRotationMatrix(leafBasis.makeBasis(xAxis, yAxis, zAxis));
    mesh.scale.setScalar(leafScale * (0.92 + rnd() * 0.16));
    mesh.castShadow = true;
    group.add(mesh);
  }

  // What fills between the flowers. Baby's breath, as florists fill a round bouquet; or greenery only (asked for, or the
  // way tall single-kind bouquets are made: tulips, lilies, irises and spikes stand in their own leaves), or eucalyptus.
  const fill = spec.filler ?? (spec.flowers.every(f => f.kind === "tulip" || f.kind === "lily") ? "greenery" : undefined);
  if (fill) group.add(foliage(kit, center, tie, [...innerPockets, ...collarPockets], spec.kinds[0], fill === "eucalyptus", flowers, DOME_R, rnd));
  else {
    // Small-headed flowers (orchids, blossom branches, lilies, spikes) leave wide valleys between them: filled with baby's
    // breath like a rose bouquet, the filler outnumbers the flowers and the bouquet reads white. Those keep every other
    // inner cushion, and the collar that hides the stems.
    const smallHeads = spec.flowers.every(f => f.kind === "lily" || (f.form !== undefined && ["orchid", "phalaenopsis", "wisteria", "gypsophila", "twig", "blossom", "spike"].includes(f.form)));
    const filling = smallHeads ? innerPockets.filter((_, i) => i % 2 === 0) : innerPockets;
    group.add(babysBreath(kit, center, tie, DOME_R, [...filling, ...collarPockets], flowers, rnd));
  }

  // Two layers of tissue gathered at the tie, angled to hug the outer baby's breath collar snugly without exposing bare stems.
  // A named wrapping color dresses the outer layer, with a lighter tint of it inside. Unnamed, the inner tissue is a
  // whisper of the flowers' own color and the ribbon a deeper shade that goes with them.
  // Slim: the sheets stand closer to upright, narrower and taller, so the paper rises round the stems like a sleeve.
  // Lying: only the sheets behind and at the sides, the paper underneath it once it's laid down; the front is open.
  const layers = [
    { inner: true, open: 0.58, r0: 0.05, width: 1.22, length: 1.64, reflex: 0.06, offset: 0.25 },
    { inner: false, open: 0.65, r0: 0.11, width: 1.38, length: 1.78, reflex: 0.09, offset: 0 },
  ];
  // (Laid down, the paper stops a little shorter, so the flowers spill out past it.)
  const form = slim ? { open: 0.42, width: 0.8, length: lying ? 0.86 : 1.02 } : { open: 1, width: 1, length: 1 };
  const outerLook = look?.layers.find(l => !l.inner);
  const sheetSize: [number, number] = outerLook ? [outerLook.width * (0.55 + 0.45 * fullness), outerLook.length * (0.82 + 0.18 * fullness)]
    : [1.38 * (0.55 + 0.45 * gather) * form.width, 1.78 * (0.82 + 0.18 * gather) * form.length];
  const { inner, outer, satin } = bouquetPapers(spec, kit, sheetSize);
  const sheets: THREE.Mesh[] = [];
  // A florist shape: every sheet of each ring laid on its ring's one cone, each over the last (as the laid-down bouquet's).
  if (look) for (const layer of look.layers) {
    const grow = 0.82 + 0.18 * fullness, longest = layer.length * grow * (1 + layer.rise * 0.5);
    const lay: WrapLayer = { r0: layer.r0, open: layer.open * grow, reflex: layer.reflex, ref: longest, inner: layer.inner, wave: layer.wave };
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + layer.offset, back = (1 - Math.cos(angle)) / 2;
      const sheet = paperSheet(lay, {
        angle, order: i, tip: layer.tip,
        width: layer.width * (0.55 + 0.45 * fullness), length: layer.length * grow * (1 + layer.rise * (back - 0.5)),
      });
      const mesh = new THREE.Mesh(sheet, layer.inner ? inner : outer);
      mesh.userData.wrapSheet = true; mesh.userData.wrapOrder = (layer.inner ? 0 : 7) + i;
      mesh.castShadow = true; group.add(mesh); sheets.push(mesh);
    }
  }
  // Its sleeve over the stems: a florist shape's own, or asked for.
  const sleeveLook = look?.sleeve ?? (spec.sleeve && !lying ? { bottom: 0.2, bottomY: -2.22, folds: 0.01 } : undefined);
  if (sleeveLook) {
    const mesh = new THREE.Mesh(stemSleeve({ top: 0.112, ...sleeveLook, tile: sheetSize }), outer);
    mesh.userData.wrapSheet = true; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); sheets.push(mesh);
  }
  if (!look) for (const layer of layers) {
    // Laid down, its paper is real paper: every sheet of a layer lies on the same flared cone round the stems
    // (`wrapAt`), so where two overlap they lie one on the other, never through each other. Standing bouquets keep
    // their own petal-shaped sheets, as they've always been.
    const length = layer.length * form.length * (0.82 + 0.18 * gather);
    const lay: WrapLayer = { r0: layer.r0, open: layer.open * form.open * (0.82 + 0.18 * gather), reflex: layer.reflex, ref: length, inner: layer.inner };
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + layer.offset, back = (1 - Math.cos(angle)) / 2, front = 1 - back;
      const width = layer.width * form.width * (0.55 + 0.45 * gather) * (1 + 0.32 * backRise * back * back);
      const sheetLength = (layer.length + 0.28 * back + backRise * back * back) * form.length * (1 - 0.04 * front) * (0.82 + 0.18 * gather);
      let sheet: THREE.BufferGeometry;
      if (lying) sheet = paperSheet(lay, { angle, order: i, width, length: sheetLength });
      else {
        sheet = petalGeometry({
          width, length: sheetLength, cup: 1.15 * (0.6 + 0.4 * gather) * (1 + 0.5 * backRise * back * back),
          curl: -0.02, reflex: layer.reflex, roll: 0.15, seed: i * 3.1 + layer.offset * 10, shade: 1, ripple: 0.04,
        }, 18, 20);
        sheet.rotateX(lay.open); sheet.translate(0, 0, layer.r0); sheet.rotateY(angle); sheet.translate(0, TIE_Y, 0);
      }
      const mesh = new THREE.Mesh(sheet, layer.inner ? inner : outer);
      // (Marked, so the photo bouquet can find its paper and stand the photos just in front of it; `wrapOrder` is the
      // order it was laid in, innermost first.)
      mesh.userData.wrapSheet = true; mesh.userData.wrapOrder = (layer.inner ? 0 : 7) + i;
      mesh.castShadow = true; group.add(mesh); sheets.push(mesh);
    }
  }

  const base = Math.min(tieOff(group, spec, kit, satin), sleeveLook ? sleeveLook.bottomY : 0);
  // In the studio it stands upright on the floor; on the stand it floats, leaning toward the viewer.
  const lean = studio || spec.surface || spec.popup ? 0.1 : 0.3;

  // A film is see-through: its sheets are drawn from the farthest to the nearest, each blending over those behind it.
  if (inner.transparent) {
    const probe = new THREE.Vector3(), tilt = new THREE.Euler(lean, 0, 0);
    sheets.map(mesh => {
      mesh.geometry.computeBoundingSphere();
      return { mesh, z: probe.copy(mesh.geometry.boundingSphere!.center).applyEuler(tilt).z };
    }).sort((a, b) => a.z - b.z).forEach(({ mesh }, rank) => { mesh.renderOrder = 2 + rank; });
  }

  if (lying) {
    const laid = laidDown(group, blooms, accent!, studio);
    // Each place has its own view of it: low over the sand so the sea shows behind, from above on a table or the bed.
    const pitch: Record<Surface, number> = { table: 0.82, marble: 0.72, bed: 0.82, window: 0.42, picnic: 0.66, beach: 0.36, bench: 0.6 };
    return spec.surface ? { ...laid, pedestal: false, surface: spec.surface, pitch: pitch[spec.surface] } : laid;
  }
  group.rotation.x = lean;
  // (In a pop-up book too: it stands on the paper floor.)
  if (studio || spec.surface || spec.popup) {
    // Standing on the floor on what reaches lowest (its sleeve, its stems, or its ribbon's tails), with room on the
    // floor round its foot for a frog or two, clear of WALL-E and EVE where they stand in front.
    group.updateMatrixWorld(true);
    const low = new THREE.Box3().setFromObject(group).min.y, stand = new THREE.Group();
    stand.add(group);
    const pair = spec.creatures.filter(c => c.kind === "robot").length > 1;
    const spots = clearSpots([[0.8, 0.42], [-0.84, 0.36], [1.08, -0.12], [-1.12, -0.06], [0.62, 0.8], [-0.66, 0.84]].map(([x, z]) => new THREE.Vector3(x, low, z)),
      robotZone(spec, { x: pair ? -0.22 : -0.1, z: 0.85 }), 3);
    return { group: stand, base: low, floats: false, pedestal: false, ...(studio ? { studio } : {}), ...(spec.surface ? { surface: spec.surface } : {}), view: { above: 1.45, distance: 8.0, elevation: 1.5, radius: 1.65 }, blooms, accent: accent!, spots, top: new THREE.Vector3(0, 0.52, 0.05) };
  }
  return { group, base, floats: true, pedestal: true, view: { above: 1.75, distance: 8.0, elevation: 1.55, radius: 1.65 }, blooms, accent: accent!, spots: [], top: new THREE.Vector3(0, 0.52, 0.05) };
}

/**
 * Ties a bouquet at the gathered paper: a satin ribbon cinched round it (a band that hugs it, a short cone that flares
 * with the paper so it sits snug all the way round) and a bow seated on the band at the front, two loops lying back
 * along the wrap, a knot and two tails (long, trailing ones when asked); or twine, wound round three times and tied in a
 * little bow. Returns the bouquet's lowest point: long tails fall below the stems' ends, and it floats that much higher.
 */
function tieOff(group: THREE.Group, spec: FlowerSpec, kit: Kit, satin: THREE.Material) {
  if (spec.tie === "twine") {
    const knot = twineTie(kit, kit.twineOf(spec.ribbon?.hex ?? JUTE), BAND);
    knot.position.y = TIE_Y + 0.01; group.add(knot);
    return -2.15;
  }
  const band = new THREE.Mesh(kit.geometry("ribbon:band", () => new THREE.CylinderGeometry(BAND.top, BAND.bottom, BAND.height, 64, 1, true)), satin);
  band.position.y = TIE_Y + 0.01; group.add(band);
  const long = spec.tie === "long";
  const bow = satinBow(kit, satin, long);
  bow.position.set(0, TIE_Y + 0.01, BAND.top + 0.03); bow.scale.setScalar(1.15);
  group.add(bow);
  return long ? Math.min(-2.15, TIE_Y + 0.01 - 1.22 * 1.15 - 0.04) : -2.15;
}

/**
 * A bouquet laid down on its side on the stand, as one is set on a table: turned so its open front faces up to the
 * viewer and its paper lies underneath, its crown to the right and a little back, its stems to the left and forward,
 * the crown lifted on its paper the way a real one rests on its flowers' cushion. Sized to rest within the stand's top,
 * and seen from a little above.
 */
function laidDown(bouquetGroup: THREE.Group, blooms: THREE.Object3D[], accent: Tone, studio?: string): Arrangement {
  const group = new THREE.Group(), turn = new THREE.Group(), lift = new THREE.Group();
  // Front (+z) up, crown (+y) away (-z).
  bouquetGroup.rotation.set(-Math.PI / 2, 0, 0);
  bouquetGroup.updateMatrixWorld(true);
  // How it rests: on the stems' end and on whatever of the crown (its paper underneath, its lowest flowers) first meets
  // the table as the crown is lowered, the line under it a real object would rest on. Tilted until that line is level.
  const points: { a: number; h: number }[] = [], v = new THREE.Vector3();
  bouquetGroup.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 400));
    for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); points.push({ a: -v.z, h: v.y }); }
  });
  const back = Math.min(...points.map(p => p.a));
  const stemEnd = points.filter(p => p.a < back + 0.25).reduce((lo, p) => (p.h < lo.h ? p : lo));
  const slope = Math.min(...points.filter(p => p.a > stemEnd.a + 0.5).map(p => (p.h - stemEnd.h) / (p.a - stemEnd.a)));
  bouquetGroup.rotation.x = -Math.PI / 2 + Math.atan(-slope);
  // Then swung round so its crown points right and a little back, its stems toward the viewer at the left.
  turn.add(bouquetGroup);
  turn.rotation.set(0, -1.38, 0);
  lift.add(turn);
  group.add(lift);
  group.updateMatrixWorld(true);
  // Sized to the stand (1.3 across its top, from the middle), and centered on it.
  const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const scale = Math.min(1, 2.75 / Math.hypot(size.x, size.z));
  lift.scale.setScalar(scale);
  lift.position.set(-mid.x * scale, 0, -mid.z * scale);
  group.updateMatrixWorld(true);
  const settled = new THREE.Box3().setFromObject(group);
  // Room on the stand beside it (for a frog, say): spots round its edge, clear of the paper, flowers and stems.
  const footprint: THREE.Vector2[] = [];
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 120));
    for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); footprint.push(new THREE.Vector2(v.x, v.z)); }
  });
  const spots: THREE.Vector3[] = [];
  for (let k = 0; k < 24 && spots.length < 3; k++) {
    const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, at = new THREE.Vector2(Math.cos(a) * 1.02, Math.sin(a) * 1.02);
    if (footprint.some(p => p.distanceTo(at) < 0.3) || spots.some(s => Math.hypot(s.x - at.x, s.z - at.y) < 0.4)) continue;
    spots.push(new THREE.Vector3(at.x, settled.min.y, at.y));
  }
  return {
    group, base: settled.min.y, floats: false, pedestal: !studio, pitch: 0.95, ...(studio ? { studio } : {}),
    view: { above: 0.3, distance: 4.6, elevation: 1.2, radius: 1.12 }, blooms, accent, spots,
    top: new THREE.Vector3(0, settled.max.y, 0),
  };
}

/**
 * Greenery in place of baby's breath, in the same pockets between the flowers and round the rim (each on its own stem
 * from the tie): the flowers' own leaves in little sprays of two or three, or eucalyptus, a stem of round, silvery leaves
 * in pairs. Each leaf leans away from any flower near it, so it peeks between the heads and never through one.
 */
function foliage(kit: Kit, center: THREE.Vector3, tie: THREE.Vector3, pockets: Pocket[], kind: FlowerKind, eucalyptus: boolean,
  flowers: { dir: THREE.Vector3; radius: number }[], domeR: number, rnd: () => number) {
  const group = new THREE.Group();
  const leafGeo = eucalyptus ? kit.geometry("leaf:eucalyptus", eucalyptusLeafGeometry) : leafFor(kit, kind);
  const strap = !eucalyptus && (kind === "tulip" || kind === "lily" || kind === "lotus");
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();
  /** A direction leaned off the pocket's axis, turned away from any flower it would reach into. */
  const clear = (d: THREE.Vector3) => {
    for (let step = 0; step < 6; step++) {
      let moved = false;
      for (const f of flowers) {
        const ang = d.angleTo(f.dir), min = f.radius / domeR + 0.05;
        if (ang < min && ang > 1e-4) { d.addScaledVector(d.clone().sub(f.dir).normalize(), (min - ang) * 0.8).normalize(); moved = true; }
      }
      if (!moved) break;
    }
    return d;
  };
  /** Stands a leaf at `at`, growing along `along`, its face turned by `spin` about it. */
  const place = (mesh: THREE.Mesh, at: THREE.Vector3, along: THREE.Vector3, spin: number, scale: number) => {
    y.copy(along).normalize();
    x.set(Math.cos(spin), 0, Math.sin(spin));
    x.addScaledVector(y, -y.dot(x));
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize(); z.crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize();
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    mesh.position.copy(at); mesh.scale.setScalar(scale); mesh.castShadow = true;
    group.add(mesh);
  };
  const stems: THREE.BufferGeometry[] = [];
  for (const pocket of pockets) {
    const dir = pocket.dir.clone();
    const u = new THREE.Vector3(dir.z, 0, -dir.x);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0); else u.normalize();
    const v = new THREE.Vector3().crossVectors(dir, u).normalize();
    const tiePt = tie.clone().addScaledVector(new THREE.Vector3(dir.x, 0, dir.z), 0.024);
    if (eucalyptus) {
      // One stem rising through the pocket, its round leaves in opposite pairs, each pair a quarter turn on from the last,
      // smaller toward the tip.
      const lean = clear(dir.clone().addScaledVector(u, (rnd() - 0.5) * 0.3).addScaledVector(v, (rnd() - 0.5) * 0.3).normalize());
      const tip = center.clone().addScaledVector(lean, pocket.topR + 0.1);
      const curve = new THREE.CatmullRomCurve3([tiePt, center.clone().addScaledVector(dir, pocket.topR * 0.55), center.clone().addScaledVector(lean, pocket.topR - 0.12), tip]);
      stems.push(new THREE.TubeGeometry(curve, 16, 0.0055, 5, false));
      const pairs = 5, spin0 = rnd() * Math.PI;
      for (let k = 0; k < pairs; k++) {
        const t = 1 - k * 0.055, at = curve.getPointAt(t), along = curve.getTangentAt(t);
        const side = new THREE.Vector3().crossVectors(along, k % 2 ? u : v).normalize();
        for (const s of [-1, 1]) {
          const out = along.clone().multiplyScalar(0.55).addScaledVector(side, s).normalize();
          place(new THREE.Mesh(leafGeo, kit.eucalyptus), at, out, spin0 + k * 1.1 + s, 0.75 + k * 0.1 + rnd() * 0.1);
        }
      }
    } else {
      // Two or three of the flowers' own leaves fanning out of the pocket from a hidden stem.
      const at = center.clone().addScaledVector(dir, pocket.topR - (strap ? 0.3 : 0.2));
      stems.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([tiePt, center.clone().addScaledVector(dir, pocket.topR * 0.5), at]), 10, 0.006, 5, false));
      const count = strap ? 2 : 2 + (rnd() < 0.5 ? 1 : 0), spin0 = rnd() * Math.PI * 2;
      for (let k = 0; k < count; k++) {
        const a = spin0 + (k / count) * Math.PI * 2;
        const out = clear(dir.clone().addScaledVector(u, Math.cos(a) * 0.42).addScaledVector(v, Math.sin(a) * 0.42).normalize());
        place(new THREE.Mesh(leafGeo, kit.green), at, out, a + Math.PI / 2, 0.36 * (0.85 + rnd() * 0.3));
      }
    }
  }
  if (stems.length) {
    const merged = mergeGeometries(stems); stems.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(merged, kit.stem); mesh.castShadow = true; group.add(mesh);
  }
  return group;
}

/** A eucalyptus leaf: round as a coin on a short stalk, a little cupped, growing out along +y from the stem. */
function eucalyptusLeafGeometry() {
  const g = new THREE.CircleGeometry(0.075, 18);
  g.translate(0, 0.088, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i), dy = p.getY(i) - 0.088;
    p.setZ(i, -2.2 * (dx * dx + dy * dy));
  }
  g.computeVertexNormals();
  return g;
}

function vase(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const profile = [[0.02, 0], [0.36, 0], [0.45, 0.06], [0.53, 0.32], [0.53, 0.62], [0.42, 0.95], [0.27, 1.2], [0.25, 1.32], [0.3, 1.45], [0.31, 1.47]];
  // One stem stands in a slim bud vase, as a single rose is given; a wide vase would swallow it.
  const n = spec.count, bud = n === 1, slim = bud ? 0.48 : 1;
  const glass = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 72), kit.glass);
  glass.scale.set(slim, 1, slim);
  group.add(glass);
  const fill = profile.filter(([, y]) => y <= 0.82).map(([x, y]) => new THREE.Vector2(x * 0.94, y + 0.01));
  fill.push(new THREE.Vector2(0.48 * 0.94, 0.82), new THREE.Vector2(0, 0.82));
  const water = new THREE.Mesh(new THREE.LatheGeometry(fill, 72), kit.vaseWater);
  water.scale.set(slim, 1, slim);
  group.add(water);

  const size = bud ? 0.95 : Math.min(0.8, Math.max(0.5, 0.6 * Math.sqrt(7 / n)));
  const center = new THREE.Vector3(0, 1.3, 0), neck = new THREE.Vector3(0, 1.32, 0);
  let accent: Tone | undefined;
  for (let i = 0; i < n; i++) {
    const polar = bud ? 0.16 : 1.1 * Math.sqrt((i + 0.5) / n), direction = onCap(polar, bud ? Math.PI / 2 : i * 2.39996 + rnd() * 0.3);
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    const head = flower(kit, kind, tone, bud && kind === "rose" && !form ? HERO_ROSE : headVariants[kind] - (rnd() < 0.35 ? 2 : 1), form);
    head.position.copy(center).addScaledVector(direction, 0.78);
    head.quaternion.setFromUnitVectors(UP, direction);
    head.rotateY(rnd() * Math.PI * 2);
    head.scale.setScalar(size * headScale[kind] * (0.92 + rnd() * 0.12));
    group.add(head); blooms.push(head);
    const girth = 0.018 * stemWeight(kind, form), spread = new THREE.Vector3(direction.x, 0, direction.z), joint = neckOf(kit, head, girth, 0.2);
    const [below, , inside] = joint.points;
    group.add(joint.receptacle);
    group.add(stem(kit, [inside, below, below.clone().lerp(neck, 0.5).addScaledVector(spread, 0.08), neck.clone().addScaledVector(spread, 0.06), new THREE.Vector3(spread.x * 0.2, 0.06, spread.z * 0.2)], girth * 0.85, girth * 1.1));
  }
  const leaves = bud ? 2 : 6;
  for (let i = 0; i < leaves; i++) {
    const { kind } = pick(i);
    const mesh = new THREE.Mesh(leafFor(kit, kind), kit.green);
    const az = (i / leaves) * Math.PI * 2 + 0.35 + (rnd() - 0.5) * 0.12;
    mesh.position.set(Math.sin(az) * 0.07, 1.32, Math.cos(az) * 0.07);
    mesh.rotation.set(-0.78, az + Math.PI, (rnd() - 0.5) * 0.08, "YXZ");
    mesh.scale.setScalar(kind === "tulip" || kind === "lily" ? 0.52 : 0.62);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return {
    group, base: 0, floats: false, pedestal: !spec.surface, ...(spec.surface ? { surface: spec.surface } : {}), view: { above: 1.3, distance: 7.6, elevation: 1.1, radius: 1.05 }, blooms, accent: accent!,
    spots: [new THREE.Vector3(0.75, 0, 0.45), new THREE.Vector3(-0.8, 0, 0.35)], top: new THREE.Vector3(0, 2.22, 0.05),
  };
}

/** Smooth river stones, instanced: one draw call for the whole shoreline. */
function stones(kit: Kit, places: { x: number; y: number; z: number; size: number }[], rnd: () => number) {
  const geometry = kit.geometry("pebble", () => {
    const raw = new THREE.IcosahedronGeometry(1, 3); raw.deleteAttribute("normal"); raw.deleteAttribute("uv");
    const g = mergeVertices(raw); raw.dispose();
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 2.6 + 1) * Math.sin(v.z * 3.1) + 0.05 * Math.sin(v.y * 6));
      p.setXYZ(i, v.x, v.y * 0.55, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
  const mesh = new THREE.InstancedMesh(geometry, kit.pebble, places.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  places.forEach((place, i) => {
    q.setFromEuler(e.set((rnd() - 0.5) * 0.4, rnd() * 6, (rnd() - 0.5) * 0.4));
    mesh.setMatrixAt(i, m.compose(at.set(place.x, place.y, place.z), q, sc.set(place.size * (1 + rnd() * 0.4), place.size * (0.8 + rnd() * 0.4), place.size)));
    mesh.setColorAt(i, c.setHSL(0.08 + rnd() * 0.5, 0.04 + rnd() * 0.05, 0.11 + rnd() * 0.12));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Tufts of grass scattered over an area, swaying together. */
export function grassPatch(kit: Kit, count: number, place: (i: number) => THREE.Vector3 | null, rnd: () => number, height = 1) {
  const blade = kit.geometry("meadow:blade", meadowBlade);
  const mesh = new THREE.InstancedMesh(blade, kit.blade, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const at = place(i);
    if (!at) continue;
    q.setFromEuler(e.set((rnd() - 0.5) * 0.4, rnd() * Math.PI, (rnd() - 0.5) * 0.4));
    mesh.setMatrixAt(n++, m.compose(at, q, sc.set(0.8, height * (0.5 + rnd() * 1.1), 0.8)));
  }
  mesh.count = n;
  return mesh;
}

/**
 * A floating island of meadow for a single flower or one branching plant to grow from: a gently domed lawn with an
 * irregular edge, layered soil below it, wind-blown grass (one instanced draw, swayed on the GPU), tiny white clover
 * heads and a few little copies of the gift's flower dotted around. Its lawn sits at y = `top` at the center.
 */
function grassIsland(spec: FlowerSpec, kit: Kit, top: number, dense: boolean) {
  const group = new THREE.Group(), rnd = random(spec.seed + 7);
  const R = 1.2, DEPTH = 0.42, dome = 0.07;
  const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  const rim = (a: number) => R * (1 + 0.05 * Math.sin(3 * a + k[0]) + 0.035 * Math.sin(7 * a + k[1]) + 0.02 * Math.sin(13 * a + k[2]));
  const heightAt = (x: number, z: number) => {
    const r = Math.hypot(x, z) / rim(Math.atan2(z, x));
    return top + dome * (1 - Math.min(1, r) ** 2) - dome;
  };

  // The lawn: a disc pulled out to the island's own outline, domed so the edge rolls away.
  const lawn = new THREE.CircleGeometry(1, 96, 0, Math.PI * 2).rotateX(-Math.PI / 2), lp = lawn.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), z = lp.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z) * rim(a);
    lp.setXYZ(i, Math.cos(a) * r, heightAt(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r);
  }
  lawn.computeVertexNormals();
  const lawnMesh = new THREE.Mesh(lawn, kit.ground);
  lawnMesh.receiveShadow = true; group.add(lawnMesh);

  // Soil: rings stepping down and in from the lawn's edge, banded like a cut through real earth.
  const seg = 96, rings = 7, soil: number[] = [], colors: number[] = [], index: number[] = [], c = new THREE.Color();
  const bands = [new THREE.Color("#4a5a2c"), new THREE.Color("#5a4230"), new THREE.Color("#6b4f37"), new THREE.Color("#4e3826"), new THREE.Color("#3a2a1d")];
  for (let j = 0; j <= rings; j++) {
    const v = j / rings, inset = 1 - 0.5 * Math.pow(v, 1.4);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, r = rim(a) * inset * (1 + (j > 0 ? (rnd() - 0.5) * 0.05 : 0));
      soil.push(Math.cos(a) * r, top - dome - v * DEPTH - (j === rings ? 0.04 * Math.sin(a * 5 + k[2]) : 0), Math.sin(a) * r);
      c.copy(bands[Math.min(bands.length - 1, Math.floor(v * bands.length))]).multiplyScalar(0.85 + rnd() * 0.25);
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1;
    index.push(a, b, d, b, e, d);
  }
  const bottomCenter = soil.length / 3;
  soil.push(0, top - dome - DEPTH - 0.06, 0); colors.push(0.2, 0.14, 0.1);
  for (let i = 0; i < seg; i++) index.push(rings * (seg + 1) + i, rings * (seg + 1) + i + 1, bottomCenter); // faces down
  const soilGeometry = new THREE.BufferGeometry();
  soilGeometry.setIndex(index);
  soilGeometry.setAttribute("position", new THREE.Float32BufferAttribute(soil, 3));
  soilGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  soilGeometry.computeVertexNormals();
  const soilMesh = new THREE.Mesh(soilGeometry, kit.earth);
  soilMesh.receiveShadow = true; group.add(soilMesh);

  // Grass: thick in the middle, thinning a little at the rim, every blade its own shade of green.
  const blade = kit.geometry("meadow:blade", meadowBlade);
  const count = dense ? 2400 : 1300;
  const grass = new THREE.InstancedMesh(blade, kit.blade, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.97, r = rim(a) * d, x = Math.cos(a) * r, z = Math.sin(a) * r;
    at.set(x, heightAt(x, z) - 0.01, z);
    q.setFromEuler(e.set((rnd() - 0.5) * 0.45, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.45));
    const h = (0.55 + rnd() * 0.75) * (1 - 0.35 * d * d);
    grass.setMatrixAt(i, m.compose(at, q, sc.set(0.9, h, 0.9)));
    const f = 0.78 + rnd() * 0.4, dry = rnd() * 0.12; // brighter or shadier, a few a touch sun-dried
    grass.setColorAt(i, tint.setRGB(f * (1 + dry), f, f * (1 - dry * 1.5)));
  }
  group.add(grass);

  // Clover: little white heads just above the grass.
  const clover = new THREE.InstancedMesh(kit.geometry("clover", () => new THREE.IcosahedronGeometry(0.022, 1)), kit.floret, 34);
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, r = rim(a) * (0.25 + 0.68 * Math.sqrt(rnd())), x = Math.cos(a) * r, z = Math.sin(a) * r;
    clover.setMatrixAt(i, m.compose(at.set(x, heightAt(x, z) + 0.07 + rnd() * 0.06, z), q.identity(), sc.setScalar(0.8 + rnd() * 0.5)));
  }
  group.add(clover);

  // A few small flowers of the gift's own kind, keeping the main one company.
  const pick = picker(spec), little: THREE.Object3D[] = [];
  // With WALL-E and EVE on the front of the lawn, the little flowers keep to its sides and back.
  const stageAt = { x: 0, z: 0.82 }, zone = robotZone(spec, stageAt);
  const spotsAt = zone.length ? [[-0.9, -0.12], [0.92, -0.2], [-0.35, -0.75], [0.48, -0.68]] : [[-0.72, 0.38], [0.78, 0.2], [-0.35, -0.7], [0.5, -0.62]];
  spotsAt.forEach(([x, z], i) => {
    const look = pick(i + 1), tall = 0.22 + rnd() * 0.14, y = heightAt(x, z);
    const tilt = look.kind === "sunflower" || look.kind === "daisy" ? 0.8 : 0.35, top = new THREE.Vector3(x, y + tall, z + 0.01);
    const girth = Math.max(0.0045, 0.01 * stemWeight(look.kind, look.form)), joint = neckOf(kit, poseOf(top, tilt), girth, 0.07);
    group.add(stem(kit, [new THREE.Vector3(x, y - 0.01, z), new THREE.Vector3(x + (rnd() - 0.5) * 0.03, y + tall * 0.45, z), ...joint.points], girth), joint.receptacle);
    const head = flower(kit, look.kind, look.tone, headVariants[look.kind] - 1, look.form);
    head.position.copy(top); head.rotation.x = tilt;
    head.scale.setScalar(0.24 * headScale[look.kind]);
    group.add(head); little.push(head);
  });

  // WALL-E and EVE stand on the front of the lawn; frogs sit on open grass, clear of the stem, the little flowers and them.
  const stage = new THREE.Vector3(stageAt.x, heightAt(stageAt.x, stageAt.z), stageAt.z);
  // The little flowers get a wider berth now that some grow as small branches leaning a little to one side.
  const taken: Disc[] = [{ x: 0, z: 0, r: 0.22 }, ...spotsAt.map(([x, z]) => ({ x, z, r: 0.24 })), ...zone];
  const frogSpots = clearSpots(
    // In view first: the front of the lawn, then its front corners beside the robots, and only then behind the stem.
    [[0.62, 0.52], [-0.62, 0.62], [0.98, 0.36], [-1.0, 0.2], [0.25, 0.45], [-0.3, 0.42], [0.75, 0.05], [-0.7, 0.2], [0.42, -0.3], [-0.5, -0.2], [0.85, -0.25], [-0.85, -0.05], [0.2, -0.5], [-0.15, -0.45]]
      .map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z)), taken, 4, 0.12);
  return {
    group, little, stage,
    bottom: top - dome - DEPTH - 0.06,
    spots: frogSpots,
    animate: (t: number) => { kit.wind.value = t; },
  };
}

/** One tapered blade of grass, dark at the root and sunlit at the tip, bent a little at the top. */
export function meadowBlade() {
  const g = new THREE.PlaneGeometry(0.035, 0.24, 1, 5).translate(0, 0.12, 0), p = g.attributes.position, colors: number[] = [];
  const base = new THREE.Color("#2f5226"), tip = new THREE.Color("#9cc46a"), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 0.24;
    p.setX(i, p.getX(i) * (1 - h * 0.85)); p.setZ(i, h * h * 0.06);
    c.copy(base).lerp(tip, h); colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function pond(spec: FlowerSpec, kit: Kit, hero: boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const WATER = 0.05, R = 1.45, night = spec.sky === "night";
  const outline = shoreline(R, spec.seed);
  const reach = (angle: number) => {
    const i = Math.round(((angle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * outline.length) % outline.length;
    return outline[i].length();
  };

  // Water: a live mirror, rippling.
  const surface = waterSurface(outline, { normalMap: kit.water_map, resolution: hero ? 1024 : 512, radius: R, night });
  surface.mesh.position.y = WATER;
  group.add(surface.mesh);

  // The bank: wet dark earth at the waterline rising to moss, then grass that meets the ground.
  const bank = kit.geometry(`pond:bank:${spec.seed % 997}`, () => {
    const rows = 7, cols = outline.length, pos: number[] = [], colors: number[] = [], index: number[] = [];
    const mud = new THREE.Color("#2d2a22"), moss = new THREE.Color("#4f6a34"), grass = new THREE.Color("#5f7f45"), c = new THREE.Color();
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= cols; i++) {
        const o = outline[i % cols], k = 0.97 + t * 0.6;
        pos.push(o.x * k, THREE.MathUtils.lerp(WATER - 0.04, 0, t) + 0.11 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.4) + Math.sin(i * 1.7 + j) * 0.01, o.y * k);
        c.copy(mud).lerp(moss, THREE.MathUtils.smoothstep(t, 0.05, 0.35)).lerp(grass, THREE.MathUtils.smoothstep(t, 0.45, 1));
        colors.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, cc = a + cols + 1, d = cc + 1;
      index.push(a, cc, b, b, cc, d);
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(index);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  });
  const bankMesh = new THREE.Mesh(bank, kit.earth);
  bankMesh.receiveShadow = true;
  group.add(bankMesh);

  // Stones half-sunk along the shore, bigger at the back.
  const stoneSpots: { x: number; y: number; z: number; size: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + rnd() * 0.08, r = reach(a) * (1.02 + rnd() * 0.12), back = Math.max(0, -Math.sin(a));
    stoneSpots.push({ x: Math.cos(a) * r, y: WATER + 0.01, z: Math.sin(a) * r, size: 0.06 + rnd() * 0.07 + back * 0.08 });
  }
  group.add(stones(kit, stoneSpots, rnd));
  // Grass gathers at the back and sides; at the front it stays low and sparse so the water shows.
  group.add(grassPatch(kit, hero ? 1300 : 700, () => {
    const a = rnd() * Math.PI * 2, front = Math.max(0, Math.sin(a));
    if (front > 0.35 && rnd() < 0.75) return null;
    const t = 0.15 + rnd() * 0.55, r = reach(a) * (0.97 + t * 0.6);
    return new THREE.Vector3(Math.cos(a) * r, 0.05 + 0.06 * (1 - t), Math.sin(a) * r);
  }, rnd, 0.35));

  // Cattails along the back of the pond.
  const reeds: { object: THREE.Object3D; phase: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const a = Math.PI + 0.25 + (i / 10) * (Math.PI - 0.5) + (rnd() - 0.5) * 0.1, r = reach(a) * (0.95 + rnd() * 0.12);
    const reed = new THREE.Group(), height = 0.7 + rnd() * 0.45;
    reed.position.set(Math.cos(a) * r, WATER, Math.sin(a) * r);
    reed.add(stem(kit, [new THREE.Vector3(0, 0, 0), new THREE.Vector3((rnd() - 0.5) * 0.05, height * 0.5, 0), new THREE.Vector3((rnd() - 0.5) * 0.08, height, 0)], 0.008));
    if (i % 3 !== 1) {
      const head = new THREE.Mesh(kit.geometry("cattail", () => new THREE.CapsuleGeometry(0.022, 0.13, 6, 12)), kit.cattail);
      head.position.y = height * 0.82; head.castShadow = true; reed.add(head);
    }
    const blade = new THREE.Mesh(kit.geometry("leaf:strap", () => strapLeafGeometry(false)), kit.green);
    blade.scale.set(0.45, height * 0.9, 0.45); blade.rotation.set(-0.22, rnd() * Math.PI * 2, 0, "YXZ"); reed.add(blade);
    group.add(reed); reeds.push({ object: reed, phase: rnd() * 10 });
  }

  // The flowers first, each measured, then spaced by its real size: a wide open rose takes more water than a bud.
  type Bloom = { head: THREE.Group; kind: FlowerKind; tone: Tone; rising: boolean; r: number; lean: THREE.Vector3 };
  const made: Bloom[] = [];
  for (let i = 0; i < spec.count; i++) {
    const { kind, tone, form } = pick(i);
    const rising = kind === "lotus" && spec.count > 2 && i % 3 === 2;
    // A flowering branch on a pond floats as its fallen blossoms, the way plumeria and sakura do, not as a standing twig.
    const branch = form === "twig" || form === "blossom";
    const head = flower(kit, kind, tone, branch ? FLOATING_BLOSSOMS : rising ? 0 : headVariants[kind] - 1 - (i % 2), form);
    if (branch) head.userData.branching = false;
    head.scale.setScalar((kind === "lotus" ? 0.64 : 0.74) * headScale[kind] * (0.9 + rnd() * 0.15));
    head.rotation.set((rnd() - 0.5) * (kind === "lotus" ? 0.1 : 0.4), rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
    // lean: how far the head's middle sits from its base, sideways. A tall spike tipped a little leans a long way.
    made.push({ head, kind, tone, rising, r: footprint(head), lean: boundsOf(head).getCenter(new THREE.Vector3()).setY(0) });
  }
  // Nine wide-open roses can't all fit on one pond: when the blooms would cover more of it than water can show, they
  // come out a little smaller, the way a photo of a crowded pond shows smaller flowers, rather than piling up.
  // Open water matters as much as the flowers: it's where the koi show and the sky reflects.
  const cover = made.reduce((sum, b) => sum + b.r * b.r, 0), fit = Math.min(1, Math.sqrt((0.3 * R * R) / cover));
  if (fit < 1) for (const b of made) { b.head.scale.multiplyScalar(fit); b.r *= fit; }
  const inPond = (r: number) => () => { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * Math.max(0.05, reach(a) * 0.86 - r); return { x: Math.cos(a) * d, z: Math.sin(a) * d }; };
  const placed: Disc[] = [];
  // Lily pads: one under each flower, then free pads (where a frog can sit) only where there is room.
  // Each flower is placed by its middle (where it really is), and its base and lily pad go wherever that puts them.
  const spots: Disc[] = made.map(b => {
    const at = placeApart(b.r, placed, inPond(b.r), 0.7); // floating flowers drift a little apart
    placed.push({ x: at.x, z: at.z, r: b.r });
    return { x: at.x - b.lean.x, z: at.z - b.lean.z, r: THREE.MathUtils.clamp(b.r * 0.7, 0.17, 0.3) };
  });
  const padCount = Math.max(7, spec.count + 4);
  for (let tries = 0; spots.length < padCount && tries < 600; tries++) {
    const r = 0.17 + rnd() * 0.13, at = inPond(r)();
    if (placed.every(q => Math.hypot(q.x - at.x, q.z - at.z) > q.r + r + 0.03)) { spots.push({ ...at, r }); placed.push({ ...at, r }); }
  }
  const padGeometry = kit.geometry("pond:lilypad", lilyPadGeometry);
  for (const s of spots) {
    const pad = new THREE.Mesh(padGeometry, kit.lilyPad);
    pad.position.set(s.x, WATER + 0.004, s.z); pad.scale.set(s.r, s.r * 0.6, s.r); pad.rotation.y = rnd() * Math.PI * 2;
    pad.receiveShadow = true; pad.castShadow = true; group.add(pad);
  }
  group.add(droplets(spots.slice(spec.count).map(s => ({ x: s.x, y: WATER + 0.01, z: s.z, r: s.r })), spec.seed));

  const floating: { object: THREE.Object3D; y: number; phase: number; drift?: { radius: number; angle: number } }[] = [];
  let perch: THREE.Vector3 | undefined;
  let accent: Tone | undefined;
  made.forEach(({ head, kind, tone, rising }, i) => {
    const spot = spots[i];
    accent ??= tone;
    // A lotus is made to sit on the water; any other flower floats with its lowest petals just touching it.
    const y = rising ? WATER + 0.55 : kind === "lotus" ? WATER + 0.035 : afloat(head, WATER);
    head.position.set(spot.x, y, spot.z);
    if (rising) {
      perch ??= new THREE.Vector3(spot.x, y + 0.3, spot.z);
      const joint = neckOf(kit, head, 0.016, 0.12);
      group.add(stem(kit, [new THREE.Vector3(spot.x, WATER - 0.05, spot.z), new THREE.Vector3(spot.x + 0.04, WATER + 0.25, spot.z), ...joint.points], 0.016), joint.receptacle);
    }
    group.add(head); blooms.push(head);
    // "Flowing" sets the open flowers drifting slowly around the pond.
    const drift = spec.flowing && !rising ? { radius: Math.hypot(spot.x, spot.z), angle: Math.atan2(spot.z, spot.x) } : undefined;
    floating.push({ object: head, y, phase: rnd() * 10, drift });
  });
  // Nearest the viewer first, so a frog or toad sits where it can be seen, not behind the flowers.
  const freePads = spots.slice(spec.count).map(s => new THREE.Vector3(s.x, WATER + 0.02, s.z)).sort((a, b) => b.z - a.z);

  // Soft rings spreading from a few flowers.
  const ripples = Array.from({ length: 3 }, (_, k) => {
    const mesh = new THREE.Mesh(kit.geometry("pond:ripple", () => new THREE.RingGeometry(0.96, 1, 96).rotateX(-Math.PI / 2)),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
    mesh.userData.at = spots[(k * 2) % spots.length];
    group.add(mesh);
    return mesh;
  });

  // WALL-E and EVE stand on the grass off the front-left of the shore. They're tall: square in front, they hide the
  // middle of the pond and look as if they're standing in it; to one side, the water stays in view beside them.
  const stageX = -reach(Math.PI * 0.72) * 0.6, stageZ = reach(Math.PI / 2) * 1.2 + 0.55;
  return {
    group, base: 0, floats: false, pedestal: false, // A low, cinematic eye line: the pond sits in the lower third, sky and moon above, water at a mirror-like angle.
    view: { above: 0.62, distance: 5.6, elevation: 0.42, radius: 1.55 }, blooms, accent: accent!,
    water: { y: WATER, radius: R, x: 0, z: 0 },
    // Frogs sit on free lily pads, and when the pond is too full for those, on the grassy bank (clear of the robots).
    spots: [...freePads, ...clearSpots([0.35, -0.35, 0.85, -0.85, 1.3, -1.3].map(off => { const a = Math.PI / 2 + off, d = reach(a) * 1.08; return new THREE.Vector3(Math.cos(a) * d, 0.1, Math.sin(a) * d); }),
      robotZone(spec, { x: stageX, z: stageZ }), 4, 0.12)].slice(0, Math.max(4, freePads.length)),
    top: perch ?? new THREE.Vector3(-1.3, 0.16, 0.8),
    stage: new THREE.Vector3(stageX, 0.08, stageZ), // on the grass off the front-left of the shore
    setSun: (direction, color) => surface.setSun(direction, color),
    setRipple: strength => surface.setRipple(strength),
    animate(t) {
      surface.update(t);
      for (const f of floating) {
        f.object.position.y = f.y + Math.sin(t * 0.9 + f.phase) * 0.008; f.object.rotation.y += 0.0006;
        if (f.drift) { const a = f.drift.angle + t * 0.08; f.object.position.x = Math.cos(a) * f.drift.radius; f.object.position.z = Math.sin(a) * f.drift.radius; }
      }
      for (const r of reeds) { r.object.rotation.z = Math.sin(t * 1.2 + r.phase) * 0.04; r.object.rotation.x = Math.sin(t * 0.9 + r.phase) * 0.03; }
      ripples.forEach((mesh, k) => {
        const phase = (t * 0.18 + k / 3) % 1, at = mesh.userData.at as { x: number; z: number; r: number };
        mesh.position.set(at.x, WATER + 0.003, at.z);
        mesh.scale.setScalar(at.r + phase * 0.6);
        (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.22;
      });
    },
  };
}

/** One long-stemmed flower with its leaves (and a rose's thorns), standing from y = −1.95 to its head near y = 0.32. */
export function singleStem(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), { kind, tone, form } = picker(spec)(0);
  const sunflower = kind === "sunflower", strap = kind === "tulip" || kind === "lily" || kind === "lotus";
  // Seen side-on at this size, the fullest rose's outer petals fold past flat and hang like a wilted rose: the single
  // stem gets its own rose, open but holding its cup. Other kinds show their fullest bloom.
  // A peony itself opens to show its golden stamens; a ranunculus, staged as a peony, keeps its tight ball of petals.
  const hero = !form && (kind === "rose" || (kind === "peony" && spec.flowers[0]?.name[0] === "peony"));
  const head = flower(kit, kind, tone, hero ? HERO_ROSE : headVariants[kind] - 1, form);
  head.position.set(0, 0.32, 0.02); head.rotation.x = sunflower ? 1.15 : hero ? 0.5 : 0.32; head.scale.setScalar(1.05 * headScale[kind]);
  group.add(head);
  head.updateMatrix();
  // A small flower stands on a slender stem with smaller leaves; a sunflower on a stout one.
  const weight = stemWeight(kind, form), girth = 0.026 * weight, leafing = Math.min(1, Math.max(0.55, weight / 0.85));
  const joint = neckOf(kit, head, girth, sunflower ? 0.3 : 0.2);
  group.add(joint.receptacle);
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, -1.95, 0),
    new THREE.Vector3(-0.04, -1.25, -0.01),
    new THREE.Vector3(0.04, -0.45, 0.015),
    ...joint.points,
  ]);
  const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 48, girth * 1.15, girth * 0.7, 8), form === "twig" ? kit.part("bark") : kit.stem);
  stemMesh.castShadow = true;
  group.add(stemMesh);
  const { leaf } = stemLeaf(kit, kind), toothed = kind === "daisy" || kind === "peony", nodePos = new THREE.Vector3();
  // Leaves alternate left and right (yaw ±π/2 points a leaf along ∓x), each turned a little toward or away from the
  // viewer, and grow from the stem's surface so none passes through it.
  const nodes = sunflower
    ? [{ t: 0.36, yaw: -1.45, scale: 1.05 }, { t: 0.54, yaw: 1.7, scale: 0.95 }, { t: 0.72, yaw: -1.2, scale: 0.82 }, { t: 0.86, yaw: 1.4, scale: 0.62 }]
    : strap
      ? [{ t: 0.28, yaw: 1.35, scale: 0.85 }, { t: 0.48, yaw: -1.35, scale: 0.78 }]
      : [{ t: 0.3, yaw: -1.35, scale: 0.95 }, { t: 0.5, yaw: 1.75, scale: 0.85 }, { t: 0.7, yaw: -1.8, scale: 0.7 }];
  for (const { t, yaw, scale } of nodes) {
    stemCurve.getPointAt(t, nodePos);
    const mesh = new THREE.Mesh(leaf, kit.green);
    mesh.position.copy(nodePos).add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.02));
    const pitch = strap ? 0.42 : sunflower ? 0.78 : 0.95;
    mesh.rotation.set(-pitch, yaw, 0, "YXZ");
    mesh.scale.setScalar(scale * (toothed ? 1.5 : 1) * leafing); // the toothed leaf is drawn smaller than the others
    mesh.castShadow = true;
    group.add(mesh);
  }
  if (kind === "rose") {
    const thorn = kit.geometry("thorn", () => new THREE.ConeGeometry(0.012, 0.05, 6));
    [0.22, 0.48, 0.68, 0.84].forEach((t, i) => {
      stemCurve.getPointAt(t, nodePos);
      const mesh = new THREE.Mesh(thorn, kit.stem);
      const side = i % 2 ? 1 : -1;
      mesh.position.copy(nodePos).x += side * 0.022;
      mesh.rotation.z = -side * 1.2;
      group.add(mesh);
    });
  }
  return { group, base: -1.95, floats: true, pedestal: true, view: { above: 1.55, distance: 7, elevation: 0.8, radius: 0.85 }, blooms: [head], accent: tone, spots: [], top: new THREE.Vector3(0.02, 0.72, 0.1) };
}

/**
 * One plant cut from the garden: a main stem crowned by the fullest bloom, side branches fanning left and right to
 * smaller blooms, a closed bud or two on short stalks, and leaves stepping up every stem, smaller toward the top.
 */
function spray(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const main = pick(0), kind = main.kind, sunflower = kind === "sunflower";
  const BASE = -1.95, TOP = 0.32;
  const { leaf, size: leafSize, strap: strapLeaf } = stemLeaf(kit, kind);
  // A flowering branch (cherry, plum, bougainvillea…) is bare in bloom: no leaves, and its buds are its own.
  const flowering = main.form === "twig";
  // A plant of small flowers grows on slender stems with smaller leaves; a sunflower plant on stout ones.
  const weight = stemWeight(kind, main.form), trunk = 0.026 * weight, twig = 0.017 * weight, leafing = Math.min(1, Math.max(0.55, weight / 0.85));
  let made: FlowerHead | undefined;
  const budParts = kit.geometry("bud:green", () => (made ??= budGeometry())[1].geometry);
  const budTip = kit.geometry("bud:petal", () => (made ??= budGeometry())[0].geometry);
  const tip = new THREE.Vector3(), tangent = new THREE.Vector3(), q = new THREE.Quaternion();

  const wood = flowering ? kit.part("bark") : kit.stem; // a flowering branch is wood all the way down
  const tube = (curve: THREE.Curve<THREE.Vector3>, radius: number, segments: number, endRadius = radius) => {
    const mesh = new THREE.Mesh(taperedTube(curve, segments, radius, endRadius, 8), wood);
    mesh.castShadow = true; group.add(mesh);
    return mesh;
  };
  /** A small swelling where a branch or bud grows out of the stem: the node, so the two meet as one plant. */
  const node = (at: THREE.Vector3, radius: number) => {
    const knot = new THREE.Mesh(kit.geometry("stem:node", () => new THREE.SphereGeometry(1, 10, 8)), wood);
    knot.position.copy(at); knot.scale.set(radius, radius * 1.5, radius);
    knot.castShadow = true; group.add(knot);
  };
  /**
   * Grows one stem along `path` and crowns it with a flower at its last point, facing along the stem, tipped up a little
   * and toward the viewer. The stem itself bends into the flower's neck (its last stretch runs straight into the head),
   * so stem and flower are one piece: no second tube, no kink, no gap. Returns the stem's curve, for leaves and branches.
   */
  const crown = (path: THREE.Vector3[], look: { kind: FlowerKind; tone: Tone; form?: FlowerForm }, variant: number, scale: number, toViewer: number, radius: number, segments: number) => {
    const end = path[path.length - 1], along = end.clone().sub(path[path.length - 2]).normalize();
    const facing = along.clone().lerp(UP, 0.3).add(new THREE.Vector3(0, 0, toViewer)).normalize();
    const head = flower(kit, look.kind, look.tone, variant, look.form);
    head.position.copy(end); head.quaternion.copy(q.setFromUnitVectors(UP, facing));
    head.scale.setScalar(scale * headScale[look.kind]);
    // A flowering branch's twig starts as thick as 0.013 of its own size: the stem narrows to exactly that, so the
    // two join seamlessly; any other flower sits on a stem narrowed to 60%.
    const tipRadius = head.userData.branching ? 0.013 * head.scale.x : radius * 0.6, neckLength = 0.15, joint = neckOf(kit, head, tipRadius, neckLength);
    // Points too near the flower would make the stem double back on itself before its neck: the neck replaces them.
    const lead = path.slice(0, -1).filter((p, i) => i === 0 || p.distanceTo(end) > neckLength * 1.6);
    const curve = new THREE.CatmullRomCurve3([...lead, ...joint.points]);
    tube(curve, radius, segments, tipRadius);
    group.add(joint.receptacle, head); blooms.push(head);
    return curve;
  };
  /**
   * A leaf growing from the stem's surface (not its middle) toward one side, -1 left or 1 right, give or take a turn
   * toward or away from the viewer, so every leaf shows its shape instead of hiding edge-on behind the stem.
   */
  const leafAt = (curve: THREE.Curve<THREE.Vector3>, t: number, side: number, scale: number, radius: number) => {
    curve.getPointAt(t, tip);
    const yaw = -side * Math.PI / 2 + (rnd() - 0.5) * 0.9;
    const mesh = new THREE.Mesh(leaf, kit.green);
    mesh.position.copy(tip).add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(radius * 0.8));
    mesh.rotation.set(-(strapLeaf ? 0.5 : 0.9 + rnd() * 0.2), yaw, (rnd() - 0.5) * 0.25, "YXZ");
    mesh.scale.setScalar(scale * leafSize * leafing);
    mesh.castShadow = true; group.add(mesh);
  };
  const taken: { t: number; side: number }[] = []; // where branches and buds leave the main stem

  // The main stem, swaying gently, crowned by the fullest bloom.
  const sway = (rnd() - 0.5) * 0.12;
  const stem = crown([
    new THREE.Vector3(0, BASE, 0), new THREE.Vector3(sway, -1.2, -0.01), new THREE.Vector3(-sway * 0.6, -0.45, 0.015),
    new THREE.Vector3(sway * 0.3, TOP - 0.06, 0.005), new THREE.Vector3(0, TOP, 0.012),
  ], main, headVariants[kind] - 1, 1, sunflower ? 0.9 : 0.25, trunk * 1.15, 48);
  // Every bloom's room: the crown first, then each side bloom as it is placed. A bloom whose branch would bring it into
  // another is moved out (and down a little) until petals at most brush, so big roses spread wider than little daisies.
  // With WALL-E and EVE standing on the front of the lawn, no bloom leans out over them.
  const robotsHere = spec.creatures.some(c => c.kind === "robot"), front = robotsHere ? 0 : 0.6;
  const above = robotsHere ? BASE + 1.15 : -Infinity; // and none hangs down to their heads
  const room: { c: THREE.Vector3; r: number }[] = [{ c: stem.getPointAt(1).add(boundsOf(blooms[0]).getCenter(new THREE.Vector3())), r: spanOf(blooms[0]) }];
  /**
   * Finds where a bloom of radius `r` (its middle `rise` above its stem tip) can go: where its branch aims if that is
   * clear, otherwise the nearest clear place further out to its own `side` and a little lower. A bloom trapped between
   * the crown and a neighbour is never shoved back and forth between them; it simply goes where there is room.
   */
  const makeRoom = (end: THREE.Vector3, r: number, floor: number, rise: number, side: number) => {
    const middle = new THREE.Vector3();
    const clearance = (p: THREE.Vector3) => Math.min(...room.map(o => middle.copy(p).setY(p.y + rise).distanceTo(o.c) - 0.7 * (r + o.r)));
    const keep = (p: THREE.Vector3) => p.set(THREE.MathUtils.clamp(p.x, -1.05, 1.05), THREE.MathUtils.clamp(p.y, floor, TOP - 0.2), THREE.MathUtils.clamp(p.z, -0.6, front));
    if (clearance(keep(end)) >= 0) return true;
    let best = end.clone(), most = clearance(best);
    for (let k = 1; k <= 30; k++) {
      // Out to its own side first, then lower, toward or away from the viewer, a little higher, and last the other side.
      for (const [dx, dy, dz] of [[0.06, 0, 0], [0.045, -0.05, 0], [0.025, -0.08, 0], [0.04, -0.03, 0.04], [0.04, -0.03, -0.04],
        [0.02, 0, 0.06], [0.02, 0, -0.06], [0.035, 0.03, 0], [-0.05, -0.02, 0]]) {
        const p = keep(end.clone().add(new THREE.Vector3(side * dx * k, dy * k, dz * k)));
        const c = clearance(p);
        if (c >= 0) { end.copy(p); return true; }
        if (c > most) { best = p; most = c; }
      }
    }
    end.copy(best);
    return false;
  };

  // Side branches fan out left and right, lower ones longer, each ending in a smaller (and often younger) bloom.
  const branches = Math.max(1, spec.count - 1);
  for (let b = 0; b < branches; b++) {
    const side = b % 2 ? 1 : -1, rise = (b + 0.5) / branches;
    const t0 = 0.34 + 0.4 * rise + (rnd() - 0.5) * 0.04;
    const reach = (0.95 - 0.45 * rise) * (0.85 + rnd() * 0.3);
    const angle = side * (0.75 + rnd() * 0.45);
    const out = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle) * 0.35 + (rnd() - 0.5) * 0.3).normalize();
    const from = stem.getPointAt(t0);
    // Out far enough, and low enough, that a side bloom never crowds the crown or the bloom above it.
    const end = from.clone().addScaledVector(out, 0.62 * reach).add(new THREE.Vector3(0, 0.85 * reach, 0));
    end.y = Math.min(end.y, TOP - 0.3 - 0.06 * b);
    const look = pick(b + 1), variant = Math.max(0, headVariants[look.kind] - 1 - (b % 2));
    let scale = (0.72 + rnd() * 0.1) * (branches > 3 ? 0.85 : 1), r = 0, middle = 0;
    const aim = end.clone();
    // Measured from the head's real middle: a tulip's cup stands tall above its stem, a daisy's sits right on it. With
    // no room anywhere, the bloom comes out a little smaller and looks again.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) { scale *= 0.85; end.copy(aim); }
      const probe = flower(kit, look.kind, look.tone, variant, look.form);
      probe.scale.setScalar(scale * headScale[look.kind]);
      const bounds = boundsOf(probe);
      r = spanOf(probe); middle = bounds.getCenter(new THREE.Vector3()).y;
      // A wide-open rose's outer petals curl well below its stem tip: what must clear the robots is the lowest petal.
      if (makeRoom(end, r, Math.max(from.y + 0.2, above - Math.min(0, bounds.min.y)), middle, side)) break;
    }
    room.push({ c: end.clone().add(new THREE.Vector3(0, middle, 0)), r });
    const branch = crown([
      from, from.clone().addScaledVector(out, 0.1 * reach).add(new THREE.Vector3(0, 0.12 * reach, 0)),
      from.clone().addScaledVector(out, 0.3 * reach).add(new THREE.Vector3(0, 0.55 * reach, 0)), end,
    ], look, variant, scale, sunflower ? 0.7 : 0.2, twig, 32);
    node(from, trunk * (1.25 - 0.35 * t0));
    taken.push({ t: t0, side });
    if (!flowering) leafAt(branch, 0.3, side, 0.55, twig);
    if (!flowering && reach > 0.75) leafAt(branch, 0.62, -side, 0.42, twig);
  }

  // A closed bud or two on short stalks, still waiting to open.
  const buds = flowering ? 0 : spec.count >= 3 ? 2 : 1;
  for (let k = 0; k < buds; k++) {
    const side = k % 2 ? -1 : 1, t0 = 0.6 + 0.16 * k;
    const out = new THREE.Vector3(side * 0.8, 0, 0.45 - k * 0.5).normalize();
    const from = stem.getPointAt(t0);
    taken.push({ t: t0, side });
    const end = from.clone().addScaledVector(out, 0.14).add(new THREE.Vector3(0, 0.32 + rnd() * 0.08, 0));
    makeRoom(end, 0.09, from.y + 0.12, 0.05, side);
    room.push({ c: end.clone(), r: 0.09 });
    const stalk = new THREE.CatmullRomCurve3([from, from.clone().addScaledVector(out, 0.07).add(new THREE.Vector3(0, 0.1, 0)), end]);
    tube(stalk, 0.011 * Math.max(0.6, weight), 14, 0.007 * Math.max(0.6, weight));
    node(from, trunk * (1.15 - 0.35 * t0));
    stalk.getTangentAt(1, tangent);
    const bud = new THREE.Group();
    bud.add(new THREE.Mesh(budParts, kit.green), new THREE.Mesh(budTip, kit.petal(main.tone)));
    bud.children.forEach(m => { m.castShadow = true; });
    bud.position.copy(end); bud.quaternion.copy(q.setFromUnitVectors(UP, tangent.clone().lerp(UP, 0.4).normalize()));
    bud.scale.setScalar((0.95 + rnd() * 0.15) * Math.min(1, Math.max(0.5, weight / 0.85)));
    group.add(bud);
  }

  // Leaves step up the main stem, alternating sides and shrinking toward the top. None grows where a branch or bud
  // leaves the stem, and one just below a branch grows on the other side of it, so nothing passes through anything.
  const leaves = flowering ? 0 : strapLeaf ? 2 : 6;
  let side = 1;
  for (let k = 0; k < leaves; k++) {
    const t = 0.08 + (0.6 * k) / Math.max(1, leaves - 1);
    const near = taken.find(x => Math.abs(x.t - t) < 0.06);
    if (near && Math.abs(near.t - t) < 0.035) continue;
    const below = taken.find(x => x.t > t && x.t - t < 0.12);
    const leafSide = near ? -near.side : below ? -below.side : side;
    leafAt(stem, t, leafSide, 1 - 0.45 * (k / leaves), trunk);
    side = -leafSide;
  }
  if (kind === "rose") {
    const thorn = kit.geometry("thorn", () => new THREE.ConeGeometry(0.012, 0.05, 6));
    [0.18, 0.36, 0.52, 0.7, 0.84].forEach((t, i) => {
      stem.getPointAt(t, tip);
      const mesh = new THREE.Mesh(thorn, kit.stem), side = i % 2 ? 1 : -1;
      mesh.position.copy(tip).x += side * 0.02;
      mesh.rotation.z = -side * 1.2;
      group.add(mesh);
    });
  }
  return { group, base: BASE, floats: true, pedestal: true, view: { above: 1.55, distance: 7.4, elevation: 0.8, radius: 1.15 }, blooms, accent: main.tone, spots: [], top: new THREE.Vector3(0.02, 0.74, 0.1) };
}

function waterfall(spec: FlowerSpec, kit: Kit, hero: boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const WATER = 0.22, POOL = { x: 0, z: 0.35, r: 1.25 };
  const rock = (seed: number, x: number, y: number, z: number, s: number, sy = s) => {
    const mesh = new THREE.Mesh(boulder(kit, seed), kit.stone);
    mesh.position.set(x, y, z); mesh.scale.set(s, sy, s); mesh.rotation.y = rnd() * 6;
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  };
  // The cliff: big stones at the base, smaller ones stacked up to a lip where the water spills.
  [[-1.1, 0.45, -1.15, 0.75, 0.9], [1.1, 0.45, -1.15, 0.75, 0.9], [-0.6, 1.25, -1.25, 0.6, 0.75], [0.62, 1.25, -1.25, 0.6, 0.75],
   [-0.48, 1.95, -1.3, 0.48, 0.5], [0.5, 1.95, -1.3, 0.48, 0.5], [0, 0.55, -1.45, 0.75, 0.9], [0, 1.45, -1.5, 0.55, 0.8], [0, 2.18, -1.45, 0.35, 0.3]]
    .forEach(([x, y, z, sc, sy], i) => rock(i + spec.seed, x, y, z, sc, sy));
  // Stones ringing the pool.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.sin(a) < -0.6) continue; // the cliff closes the back
    rock(i + 20, POOL.x + Math.cos(a) * (POOL.r + 0.12), 0.12, POOL.z + Math.sin(a) * (POOL.r + 0.05), 0.2 + rnd() * 0.12, 0.16 + rnd() * 0.08);
  }
  const bed = new THREE.Mesh(kit.geometry("pond:bed", () => new THREE.CircleGeometry(1.52, 64).rotateX(-Math.PI / 2)), kit.bed);
  bed.position.set(POOL.x, 0.04, POOL.z); bed.scale.setScalar(POOL.r / 1.52); group.add(bed);
  const surface = waterSurface(shoreline(POOL.r, spec.seed + 3), { normalMap: kit.water_map, resolution: hero ? 1024 : 512, radius: POOL.r, night: spec.sky === "night" });
  surface.mesh.position.set(POOL.x, WATER, POOL.z); surface.setRipple(2.2); group.add(surface.mesh);

  // Two sheets of falling water, scrolling at different speeds for depth.
  const fall = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.3, -1.2), new THREE.Vector3(0, 2.32, -1.0), new THREE.Vector3(0, 1.6, -0.82), new THREE.Vector3(0, 0.8, -0.72), new THREE.Vector3(0, WATER + 0.02, -0.6)]);
  const sheets = [0.62, 0.5].map((width, i) => {
    const mesh = new THREE.Mesh(ribbonGeometry(fall, width, new THREE.Vector3(1, 0, 0), 48), i ? kit.fallsSheet.clone() : kit.fallsSheet);
    mesh.position.z = i * 0.04;
    group.add(mesh);
    return mesh;
  });
  const sheetMaps = sheets.map((mesh, i) => {
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (i === 0) return material.map!;
    material.map = material.map!.clone(); material.map.userData = {}; material.map.needsUpdate = true;
    return material.map;
  });
  sheetMaps.forEach(m => { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(1, 2.5); });

  // Spray where the water lands.
  const sprayCount = 140, spray = new Float32Array(sprayCount * 3), seeds = Array.from({ length: sprayCount }, () => [rnd(), rnd(), rnd()]);
  const sprayGeometry = new THREE.BufferGeometry();
  sprayGeometry.setAttribute("position", new THREE.BufferAttribute(spray, 3));
  const sprayPoints = new THREE.Points(sprayGeometry, kit.foam);
  sprayPoints.frustumCulled = false;
  group.add(sprayPoints);

  // Flowers: some float in the pool, a few grow from the ledges, and with "flowing" some ride the falls.
  const floating: { object: THREE.Object3D; y: number; phase: number }[] = [];
  const riders: { object: THREE.Object3D; offset: number }[] = [];
  let accent: Tone | undefined;
  // Where a frog sits (on the rim stones toward the front, between the planted banks and clear of WALL-E and EVE's spot,
  // where it can be seen): the flowers keep clear of it, and of each other.
  const frogSpots = [1.0, Math.PI - 0.95].map(a => new THREE.Vector3(POOL.x + Math.cos(a) * (POOL.r + 0.08), 0.22, POOL.z + Math.sin(a) * (POOL.r + 0.08)));
  const afloatHere: Disc[] = frogSpots.map(s => ({ x: s.x, z: s.z, r: 0.45 }));
  let banked = 0;
  /**
   * Land flowers grow on the banks either side of the pool, framing the falls, tall enough to read; only water flowers
   * float. Alternating sides, each clear of the frogs and the others, shrinking a little on a crowded bank. When a bank
   * is full the flower floats in the pool instead (false), rather than growing into another.
   */
  const onBank = (head: THREE.Group, kind: FlowerKind, form?: FlowerForm) => {
    const full = 0.74 * headScale[kind], side = banked % 2 ? -1 : 1;
    head.scale.setScalar(full);
    head.rotation.set(0.38, (rnd() - 0.5) * 0.6, side * -0.12);
    let r = Math.max(0.16, footprint(head)), at = { x: 0, z: 0, clear: false };
    for (let attempt = 0; attempt < 4 && !at.clear; attempt++) {
      if (attempt) { head.scale.multiplyScalar(0.85); r *= 0.85; }
      // Each bank runs from beside the falls round to just short of the frog's stone, and stays inside the frame.
      at = placeApart(r, afloatHere, () => {
        const a = side > 0 ? -0.45 + rnd() * 0.85 : Math.PI + 0.45 - rnd() * 0.85, d = POOL.r + 0.28 + rnd() * 0.3;
        return { x: POOL.x + Math.cos(a) * d, z: POOL.z + Math.sin(a) * d };
      });
    }
    if (!at.clear) { head.scale.setScalar(0.62 * headScale[kind]); head.rotation.set(0, 0, 0); return false; }
    banked++;
    afloatHere.push({ ...at, r });
    // Placed by its middle, where its blooms really are (a flowering branch spreads well off its base), with the stem
    // rising from under its base.
    head.position.set(0, 0, 0);
    const lean = boundsOf(head).getCenter(new THREE.Vector3()).setY(0);
    const ground = new THREE.Vector3(at.x - lean.x, 0, at.z - lean.z), height = 0.5 + rnd() * 0.4;
    head.position.set(ground.x + side * -0.04, height, ground.z + 0.06);
    const girth = 0.018 * stemWeight(kind, form), joint = neckOf(kit, head, head.userData.branching ? 0.013 * head.scale.x : girth, 0.12);
    group.add(stem(kit, [ground, ground.clone().add(new THREE.Vector3(side * 0.02, height * 0.5, 0.02)), ...joint.points], girth), joint.receptacle);
    const leaf = new THREE.Mesh(kit.geometry("leaf:strap", () => strapLeafGeometry(false)), kit.green);
    leaf.position.copy(ground); leaf.scale.setScalar(0.42 + rnd() * 0.12); leaf.rotation.set(-0.5, rnd() * Math.PI * 2, 0, "YXZ");
    group.add(leaf);
    return true;
  };
  for (let i = 0; i < spec.count; i++) {
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    const head = flower(kit, kind, tone, headVariants[kind] - 1, form);
    head.scale.setScalar(0.62 * headScale[kind]);
    if (spec.flowing && i < 3) {
      riders.push({ object: head, offset: i / 3 });
      head.userData.drifting = true; // riding the falls: no place for a bird to land
    } else if (i % 4 === 3) {
      const side = i % 8 === 3 ? -1 : 1, ledge = new THREE.Vector3(side * (0.95 + rnd() * 0.2), 1.55 + rnd() * 0.3, -0.85);
      head.position.copy(ledge).add(new THREE.Vector3(0, 0.28, 0.05));
      head.rotation.x = 0.5;
      const girth = 0.016 * stemWeight(kind, form), joint = neckOf(kit, head, girth, 0.1);
      group.add(stem(kit, [ledge, ledge.clone().add(new THREE.Vector3(0, 0.1, 0.02)), ...joint.points], girth), joint.receptacle);
    } else if (kind !== "lotus" && onBank(head, kind, form)) {
      // planted on a bank
    } else {
      // A crowded pool shrinks a flower a little rather than piling it onto another (or onto the frog's bank).
      let r = footprint(head), at = { x: 0, z: 0, clear: false };
      for (let attempt = 0; attempt < 4 && !at.clear; attempt++) {
        if (attempt) { head.scale.multiplyScalar(0.85); r *= 0.85; }
        at = placeApart(r, afloatHere, () => {
          const a = rnd() * Math.PI * 2, d = 0.3 + Math.sqrt(rnd()) * Math.max(0.1, POOL.r - 0.2 - r);
          return { x: POOL.x + Math.cos(a) * d, z: POOL.z + Math.abs(Math.sin(a)) * d * 0.8 };
        });
      }
      afloatHere.push({ ...at, r });
      const y = afloat(head, WATER);
      head.position.set(at.x, y, at.z);
      floating.push({ object: head, y, phase: rnd() * 10 });
    }
    group.add(head); blooms.push(head);
  }
  const lily = kit.geometry("pond:pad", () => new THREE.CircleGeometry(1, 40, 0.18, Math.PI * 2 - 0.36).rotateX(-Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const pad = new THREE.Mesh(lily, kit.pad), a = 0.4 + i * 0.7;
    pad.position.set(POOL.x + Math.cos(a) * 0.85, WATER + 0.006, POOL.z + Math.sin(a) * 0.55); pad.scale.setScalar(0.22 + rnd() * 0.08);
    group.add(pad);
  }

  const lift = new THREE.Vector3();
  return {
    group, base: 0, floats: false, pedestal: false, view: { above: 1.25, distance: 7.4, elevation: 0.7, radius: 1.8 }, blooms, accent: accent!,
    water: { y: WATER, radius: POOL.r, x: POOL.x, z: POOL.z },
    spots: frogSpots, top: new THREE.Vector3(0.62, 1.62, -1.15),
    stage: new THREE.Vector3(POOL.x, 0, POOL.z + POOL.r + 0.5),
    setSun: (direction, color) => surface.setSun(direction, color),
    animate(t) {
      sheetMaps[0].offset.y = t * 0.9; sheetMaps[1].offset.y = t * 1.3;
      surface.update(t);
      kit.water_map.offset.set(t * 0.03, t * 0.02);
      seeds.forEach(([a, b, c], i) => {
        const life = (t * (0.9 + a * 0.6) + b) % 1, angle = c * Math.PI * 2, speed = 0.3 + a * 0.4;
        spray.set([Math.cos(angle) * speed * life * 0.9, WATER + 0.02 + (1.4 * life - 1.6 * life * life) * (0.4 + b * 0.4), -0.6 + Math.sin(angle) * speed * life * 0.6], i * 3);
      });
      sprayGeometry.attributes.position.needsUpdate = true;
      for (const f of floating) { f.object.position.y = f.y + Math.sin(t * 0.9 + f.phase) * 0.01; f.object.rotation.y += 0.001; }
      for (const r of riders) {
        // Ride down the falls, then drift out across the pool toward the viewer, and begin again.
        const p = (t * 0.12 + r.offset) % 1;
        if (p < 0.4) { fall.getPointAt(p / 0.4, lift); r.object.position.set(lift.x + Math.sin(r.offset * 9) * 0.15, lift.y + 0.05, lift.z + 0.06); }
        else { const q = (p - 0.4) / 0.6; r.object.position.set(Math.sin(r.offset * 9) * 0.15 + Math.sin(q * 3 + r.offset * 5) * 0.4, WATER + 0.01, -0.55 + q * 1.75); }
        r.object.rotation.y = t * 0.6 + r.offset * 4;
        const scale = 0.62 * headScale[r.object.userData.kind as FlowerKind];
        r.object.scale.setScalar(Math.max(0.001, scale * Math.min(1, p * 12, (1 - p) * 8)));
      }
    },
  };
}

function meadow(spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const R = 1.75, rise = 0.24, heightAt = (x: number, z: number) => rise * Math.pow(Math.max(0, 1 - (x * x + z * z) / (R * R)), 1.6);
  const ground = new THREE.Mesh(kit.geometry("meadow:ground", () => {
    const g = new THREE.CircleGeometry(R, 64, 0, Math.PI * 2).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    return g;
  }), kit.ground);
  ground.receiveShadow = true; group.add(ground);

  // Grass: one instanced draw for thousands of blades, swaying in a shared wind.
  const blade = kit.geometry("meadow:blade", meadowBlade);
  const bladeCount = dense ? 2600 : 1400;
  // Sparse grass spilling past the mound so its edge disappears into the field.
  group.add(grassPatch(kit, dense ? 1600 : 800, () => {
    const a = rnd() * Math.PI * 2, d = R * (0.92 + Math.pow(rnd(), 1.8) * 1.1);
    return new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);
  }, rnd, 0.8));
  const grass = new THREE.InstancedMesh(blade, kit.blade, bladeCount);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  for (let i = 0; i < bladeCount; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (R - 0.04), x = Math.cos(a) * d, z = Math.sin(a) * d;
    at.set(x, heightAt(x, z) - 0.01, z);
    q.setFromEuler(e.set((rnd() - 0.5) * 0.3, rnd() * Math.PI, (rnd() - 0.5) * 0.3));
    const h = 0.6 + rnd() * 0.9; sc.set(1, h, 1);
    grass.setMatrixAt(i, m.compose(at, q, sc));
  }
  group.add(grass);

  const swaying: { object: THREE.Object3D; phase: number }[] = [];
  const nodePos = new THREE.Vector3();
  let accent: Tone | undefined, top = new THREE.Vector3(0, 1, 0);
  // WALL-E and EVE stand at the front of the meadow: when they're in the gift, the flowers leave them a clearing.
  const STAGE = { x: 0, z: 1.2 }, zone = robotZone(spec, STAGE), clearing = zone.length ? 1 : 0;
  const plants: Disc[] = [];
  for (let i = 0; i < spec.count; i++) {
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    let a = i * 2.39996 + rnd() * 0.4;
    const d = Math.sqrt((i + 0.5) / spec.count) * (R - 0.35);
    // Out of the robots' clearing, turning round the meadow until it is also clear of the flowers already planted.
    const blocked = (b: number) => zone.some(q => Math.hypot(Math.cos(b) * d - q.x, Math.sin(b) * d - q.z) < q.r + 0.3)
      || (clearing > 0 && plants.some(q => Math.hypot(Math.cos(b) * d - q.x, Math.sin(b) * d - q.z) < 0.34));
    const start = a;
    for (let turn = 0; turn < 18 && blocked(a); turn++) a += 0.35;
    // Still in the robots' way (a crowded meadow, a dance floor): it grows at the mirrored place at the back instead.
    if (zone.some(q => Math.hypot(Math.cos(a) * d - q.x, Math.sin(a) * d - q.z) < q.r + 0.3)) a = Math.atan2(-Math.abs(Math.sin(start)), Math.cos(start));
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    plants.push({ x, z, r: 0.34 });
    const plant = new THREE.Group();
    plant.position.set(x, heightAt(x, z), z);
    const sunflower = kind === "sunflower";
    const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
    const tall = (sunflower ? 1.15 : 0.58) + rnd() * 0.28;
    const lean = sunflower ? 0.12 : 0.03;
    const bowX = (rnd() - 0.5) * 0.06;
    const girth = 0.02 * stemWeight(kind, form), joint = neckOf(kit, poseOf(new THREE.Vector3(0, tall, lean), sunflower ? 1.2 : 0.45), girth, sunflower ? 0.22 : 0.12);
    plant.add(joint.receptacle);
    const stemPoints = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(bowX, tall * (sunflower ? 0.45 : 0.42), lean * 0.3), ...joint.points];
    const stemCurve = new THREE.CatmullRomCurve3(stemPoints);
    const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 24, girth * 1.1, girth * 0.7, 7), kit.stem);
    stemMesh.castShadow = true;
    plant.add(stemMesh);

    const leaf = leafFor(kit, kind);
    const leafCount = sunflower ? 5 : 3;
    const baseYaw = (i * 1.7 + rnd() * 0.5) % (Math.PI * 2);
    for (let l = 0; l < leafCount; l++) {
      const frac = l / Math.max(1, leafCount - 1);
      const t = strap ? 0.14 + frac * 0.38 : sunflower ? 0.22 + frac * 0.6 : 0.24 + frac * 0.48;
      stemCurve.getPointAt(t, nodePos);
      const leafMesh = new THREE.Mesh(leaf, kit.green);
      leafMesh.position.copy(nodePos);
      const yaw = baseYaw + l * 2.39996 + (rnd() - 0.5) * 0.16;
      const pitch = strap ? 0.38 + frac * 0.14 : sunflower ? 0.76 + (1 - frac) * 0.14 : 0.82 + (1 - frac) * 0.12;
      leafMesh.rotation.set(-pitch, yaw, (rnd() - 0.5) * 0.06, "YXZ");
      const leafScale = sunflower ? 0.82 - frac * 0.3 : strap ? 0.58 - frac * 0.08 : 0.68 - frac * 0.14;
      leafMesh.scale.setScalar(leafScale);
      leafMesh.castShadow = true;
      plant.add(leafMesh);
    }
    const head = flower(kit, kind, tone, headVariants[kind] - 1, form);
    // A sunflower head is heavy: it faces outward and nods forward instead of looking at the sky.
    head.position.set(0, tall, lean); head.rotation.x = sunflower ? 1.2 : 0.45; head.scale.setScalar((sunflower ? 0.62 : 0.5) * headScale[kind]);
    // Twenty big blooms share the meadow by each taking a little less room, never by growing into each other.
    const share = (R - 0.35) * Math.sqrt(0.6 / spec.count), wide = footprint(head);
    if (wide > share) head.scale.multiplyScalar(share / wide);
    plant.add(head);
    plant.rotation.y = Math.atan2(-x, 2.5 - z) * 0.3; // turn gently toward the viewer
    group.add(plant); blooms.push(head);
    swaying.push({ object: plant, phase: rnd() * 10 });
    const world = plant.position.clone().add(new THREE.Vector3(0, tall + 0.1, 0));
    if (world.y > top.y || i === 0) top = world;
  }
  // The field beyond: smaller blooms of the same flowers scattered behind and to the sides, thinning into the haze, so
  // the meadow reads as a field rather than one row on a lawn. Each keeps clear of the others and of the main plants.
  // Frogs first (on open grass, clear of every plant and the robots' clearing), so the field leaves them their spots.
  const frogSpots = clearSpots(
    [[0.9, 0.95], [-1.0, 0.8], [1.25, 0.35], [-1.3, 0.2], [0.55, 1.35], [-0.6, 1.3], [1.35, -0.3], [-1.35, -0.35], [0.2, 1.5],
      // and, for a crowded meadow, the grass just inside its edge, front first
      ...[1.58, 1.68].flatMap(ring => Array.from({ length: 12 }, (_, k) => { const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5; return [Math.cos(a) * ring, Math.sin(a) * ring]; }))]
      .map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z)),
    [...plants, ...zone], 4, 0.16);
  const field: Disc[] = [...plants.map(p => ({ ...p, r: 0.28 })), ...zone, ...frogSpots.map(f => ({ x: f.x, z: f.z, r: 0.3 }))];
  for (let k = 0, tries = 0; k < 26 && tries < 500; tries++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 1.5 * Math.PI, d = R * (0.55 + rnd() * 1.05), x = Math.cos(a) * d, z = Math.sin(a) * d;
    // Inside the camera's frame (the far back reads narrower, so it can run deeper), clear of every other plant.
    if (z > 0.55 || Math.hypot(x, z * 0.4) > 1.85 || field.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 0.16)) continue;
    field.push({ x, z, r: 0.16 });
    const { kind, tone, form } = pick(k + spec.count);
    const plant = new THREE.Group(), far = Math.min(1, d / (R * 1.6)), sunflower = kind === "sunflower";
    const tall = (sunflower ? 0.95 : 0.5) * (1 - 0.25 * far) + rnd() * 0.15, tilt = sunflower ? 1.1 : 0.4;
    plant.position.set(x, heightAt(x, z), z);
    const head = flower(kit, kind, tone, headVariants[kind] - 1, form);
    head.position.set(0, tall, 0); head.rotation.x = tilt;
    head.scale.setScalar((sunflower ? 0.42 : 0.36) * headScale[kind] * (1 - 0.3 * far));
    // A slim stem running up into the flower's own neck, as the main plants' do, so the two are one piece.
    const girth = 0.013 * stemWeight(kind, form), joint = neckOf(kit, poseOf(new THREE.Vector3(0, tall, 0), tilt), girth, 0.1);
    const stalk = new THREE.Mesh(taperedTube(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3((rnd() - 0.5) * 0.04, tall * 0.45, 0), ...joint.points]), 12, girth * 1.1, girth * 0.7, 5), kit.stem);
    plant.add(stalk, joint.receptacle, head);
    plant.rotation.y = Math.atan2(-x, 2.5 - z) * 0.3;
    group.add(plant);
    swaying.push({ object: plant, phase: rnd() * 10 });
    k++;
  }
  return {
    group, base: 0, floats: false, pedestal: false, view: { above: 1.05, distance: 7, elevation: 0.75, radius: 1.85 }, blooms, accent: accent!,
    spots: frogSpots,
    top,
    stage: new THREE.Vector3(0, heightAt(0, 1.2), 1.2),
    animate(t) {
      kit.wind.value = t;
      for (const s of swaying) { s.object.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.06; s.object.rotation.x = Math.sin(t * 0.8 + s.phase * 1.3) * 0.04; }
    },
  };
}

/** One small stem of the gift's first flower, to be held in a hand. Stands on its cut end, facing +y. */
export function heldFlower(spec: FlowerSpec, kit: Kit) {
  const { kind, form } = spec.flowers[spec.held ?? 0];
  const tone = toneFor(heldColor(spec), spec.shade, kind);
  const group = new THREE.Group();
  const girth = 0.022 * stemWeight(kind, form), tilt = kind === "sunflower" || kind === "daisy" ? 1.1 : 0.3, joint = neckOf(kit, poseOf(new THREE.Vector3(0, 0.6, 0.03), tilt), girth, 0.12);
  group.add(stem(kit, [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.01, 0.28, 0.01), ...joint.points], girth), joint.receptacle);
  const leaf = new THREE.Mesh(leafFor(kit, kind), kit.green);
  leaf.position.set(0, 0.28, 0.01); leaf.rotation.set(-0.85, 1.3, 0, "YXZ"); leaf.scale.setScalar(0.5); leaf.castShadow = true;
  const head = flower(kit, kind, tone, headVariants[kind] - 1, form);
  // Flat faces (sunflower, daisy) tip toward the viewer so they read as flowers, not discs.
  head.position.set(0, 0.6, 0.03); head.rotation.x = tilt; head.scale.setScalar(0.55 * headScale[kind]);
  group.add(leaf, head);
  return group;
}

/** No flowers grown: the named characters on the studio floor, framed close. */
function robotStage(spec: FlowerSpec): Arrangement {
  const robots = spec.creatures.filter(c => c.kind === "robot"), pair = robots.length > 1, trio = robots.length > 2;
  // EVE hovers taller than WALL-E, so the camera centers higher when she's there (and for the snowman, who is nearly her height).
  const tall = robots.some(c => c.species === "EVE"), snowman = robots.some(c => c.species === "Snowman");
  // When EVE flies, the camera stands back to keep her whole flight in view.
  const flying = Boolean(spec.moves?.some(m => m.move === "fly"));
  // the snowman's bigger moves need headroom: a jump, a sneeze that sends his head up, his pieces hanging apart in the air.
  const leaping = snowman && Boolean(spec.moves?.some(m => m.robot === "Snowman" && ["jump", "sneeze", "fallapart"].includes(m.move)));
  // All three stand in a row (WALL-E, EVE, then the snowman): the stage slides left so the row is centered.
  const places = castPlaces(robots.map(c => c.species as Robot)), middle = trio ? (Math.min(...places.map(p => p.x)) + Math.max(...places.map(p => p.x))) / 2 : 0;
  const closeUp = snowman && !pair
    ? leaping ? { above: 0.66, distance: 4.5, elevation: 0.42, radius: 0.82 } : { above: 0.5, distance: 3.7, elevation: 0.42, radius: 0.68 }
    : { above: tall || snowman ? 0.6 : 0.42, distance: trio ? 5.3 : pair ? 4.3 : 3.4, elevation: 0.42, radius: trio ? 1.55 : pair ? 1.12 : 0.6 };
  // With the snowman the stage says where everyone will stand (the models arrive later, and nothing else is here to measure),
  // so the camera centers on all of them, and leaves headroom for his leaps.
  const frame = snowman ? {
    top: leaping ? 1.5 : tall ? 1.12 : 0.98, front: 0.1 + Math.max(...places.map(p => p.z + p.r)),
    minX: -middle + Math.min(...places.map(p => p.x - p.r)), maxX: -middle + Math.max(...places.map(p => p.x + p.r)),
  } : undefined;
  // Just the studio floor under them: nothing extra to draw.
  return {
    ...(frame ? { frame } : {}),
    group: new THREE.Group(), base: 0, floats: false, pedestal: false,
    view: flying
      ? { above: 0.72, distance: trio ? 5.6 : pair ? 4.9 : 4.3, elevation: 0.42, radius: trio ? 1.7 : pair ? 1.35 : 1.0 }
      : leaping && pair ? { ...closeUp, above: 0.7, distance: closeUp.distance + 0.5 } : closeUp,
    blooms: [], accent: toneFor(heldColor(spec), spec.shade, spec.flowers[spec.held ?? 0].kind),
    // Where a frog sits: beside the pair, or closer in beside one robot so it stays in the closer frame (first on the
    // left, clear of WALL-E, who drives in toward the right).
    // (With all three in a row there's no room at its ends: frogs sit out in front, between them.)
    spots: trio ? [new THREE.Vector3(-0.42 + middle, 0, 0.62), new THREE.Vector3(0.55 + middle, 0, 0.62)]
      : pair ? [new THREE.Vector3(0.95, 0, 0.35), new THREE.Vector3(-1, 0, 0.36)] : [new THREE.Vector3(-0.46, 0, 0.52), new THREE.Vector3(0.62, 0, -0.05)],
    top: new THREE.Vector3(0, 1.1, 0),
    stage: new THREE.Vector3(-middle, 0, 0.1),
  };
}

/**
 * The little hand-tied bouquet the snowman hugs in both arms: the gift's own bouquet (its flowers, colors, wrapping and
 * ribbon), made small. It stands on its foot at the origin, `height` tall, for his hands to take by the handle.
 */
export function carriedBouquet(spec: FlowerSpec, kit: Kit) {
  const made = bouquet({ ...spec, setting: "bouquet", bare: undefined, carry: undefined, holder: undefined, moves: undefined, creatures: [], unbox: undefined, bursts: undefined, burstTints: undefined, wrapShape: undefined, sleeve: undefined, studio: undefined, tie: spec.tie === "long" ? undefined : spec.tie }, kit);
  made.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(made.group), size = bounds.getSize(new THREE.Vector3()), mid = bounds.getCenter(new THREE.Vector3());
  // Sized to his short twig arms: no wider than his neck, and short enough to fit under his chin when he hugs it, so
  // nothing of it has to go through him and his face always shows over it.
  const height = Math.min(0.24, (0.2 / Math.max(size.x, size.z)) * size.y), scale = height / size.y;
  const object = new THREE.Group();
  made.group.scale.setScalar(scale);
  made.group.position.set(-mid.x * scale, -bounds.min.y * scale, -mid.z * scale);
  object.add(made.group);
  // How far up from its foot the ribbon is: his hands hold the gathered stems just under it.
  const tie = (TIE_Y - bounds.min.y) * scale;
  return { object, height, tie, animate: made.animate ? (t: number) => made.animate!(t) : undefined };
}

/**
 * Plants a single stem or one branching plant in a floating island of meadow, in place of the stone pedestal: its
 * stem rises from the middle of the lawn, and the camera stands back to take in the island too.
 */
function onIsland(plant: Arrangement, spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  // How tall the plant really stands: a hyacinth or snapdragon spike rises far above a rose's head, and the camera
  // has to step back and look up to fit it, or its tip is cut off.
  const tallest = boundsOf(plant.group).max.y, extra = Math.max(0, tallest - 0.75);
  const island = grassIsland(spec, kit, plant.base, dense);
  plant.group.add(island.group);
  const lowered = plant.base - island.bottom;
  const own = plant.animate;
  return {
    ...plant,
    base: island.bottom,
    pedestal: false,
    blooms: [...plant.blooms, ...island.little],
    spots: island.spots,
    stage: island.stage,
    view: { ...plant.view, above: plant.view.above + lowered * 0.8 + extra * 0.5, distance: plant.view.distance + 0.6 + extra * 1.6, radius: Math.max(plant.view.radius, 1.3) },
    top: plant.top.clone().setY(Math.max(plant.top.y, tallest)),
    animate(t) { island.animate(t); own?.(t); },
  };
}

export { onCap, themeRibbons };

/**
 * Under the sea: the flowers named stand on the sand as a hand-tied bouquet (one long stem when "a single" one is
 * said), floating a little as things do in water, the light through the waves playing over them; with none named, a
 * little reef for the fish to circle. (The sea round them is the world's place: see undersea.ts.)
 */
function underTheSea(spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  if (!spec.count) return reef(spec);
  const inner = spec.count === 1 ? singleStem({ ...spec, setting: "single" }, kit) : buildArrangement({ ...spec, setting: "bouquet" }, kit, dense);
  drench(inner.group);
  return {
    ...inner, pedestal: false,
    view: { ...inner.view, distance: inner.view.distance + 0.6, radius: Math.max(inner.view.radius + 0.45, 1.9) },
  };
}

export function buildArrangement(spec: FlowerSpec, kit: Kit, dense = false): Arrangement {
  if (spec.bare) return robotStage(spec);
  const built = (() => {
    switch (spec.setting) {
      case "pond": return pond(spec, kit, dense);
      case "moonpond": return moonPond(spec, dense);
      case "underwater": return underTheSea(spec, kit, dense);
      case "photobouquet": case "conebouquet": return photoBouquet(spec, kit);
      case "conecup": return coneCup(spec, kit);
      case "flowerbox": return flowerBox(spec, kit, "round");
      case "heartbox": return flowerBox(spec, kit, "heart");
      case "christmas": return christmasGift(spec, kit);
      case "waterfall": return waterfall(spec, kit, dense);
      case "meadow": return meadow(spec, kit, dense);
      case "vase": return vase(spec, kit);
      case "single": return onIsland(singleStem(spec, kit), spec, kit, dense);
      case "spray": return onIsland(spray(spec, kit), spec, kit, dense);
      default: return bouquet(spec, kit);
    }
  })();
  // Dew on the petals when asked for ("with morning dew"), and after rain: a few drops on each flower.
  if ((spec.effects.includes("dew") || spec.weather.includes("rain")) && built.blooms.length) {
    const rnd = random(spec.seed + 77), drop = kit.geometry("dew", () => new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const each = THREE.MathUtils.clamp(Math.round(240 / built.blooms.length), 3, 14);
    built.group.updateMatrixWorld(true);
    for (const bloom of built.blooms) bedew(bloom, drop, kit.dew, rnd, each);
  }
  // Gifts stand in front of the flowers: the camera steps back to frame them in too.
  if (spec.gifts?.length) built.view = { ...built.view, radius: built.view.radius + 0.5, distance: built.view.distance + 1.2 };
  // WALL-E and EVE stand in front of the flowers: the camera stands back a little to frame them in too.
  const robots = spec.creatures.filter(c => c.kind === "robot").length;
  if (robots) built.view = { ...built.view, radius: built.view.radius + (robots > 2 ? 0.7 : robots > 1 ? 0.4 : 0.2), distance: built.view.distance + (robots > 2 ? 1.5 : robots > 1 ? 0.9 : 0.4) };
  return built;
}

/** Frees what a rebuild created, leaving the kit's shared materials and cached geometry alone. */
export function disposeArrangement(group: THREE.Object3D, kit: Kit) {
  // Flowers set under the sea wear copies of their materials (see undersea.ts): the dry originals go too.
  group.traverse(object => {
    for (const material of (object.userData.dryMaterials as THREE.Material[] | undefined) ?? []) {
      if (kit.owns(material)) continue;
      for (const value of Object.values(material)) if (value instanceof THREE.Texture && !value.userData.shared) value.dispose();
      material.dispose();
    }
  });
  group.traverse(object => {
    if ((object as { isReflector?: boolean }).isReflector) (object as unknown as { dispose(): void }).dispose();
    if (object instanceof THREE.Points && !object.geometry.userData.cached) object.geometry.dispose();
    // A posed character's skeleton (the snowman's) keeps its bones on the graphics card: let that go with him.
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    // Glows and glints made for one arrangement (marked as theirs) go with it, texture and all.
    if ((object instanceof THREE.Sprite || object instanceof THREE.Points) && (object.material as THREE.Material).userData.own) {
      const material = object.material as THREE.SpriteMaterial | THREE.PointsMaterial;
      material.map?.dispose(); material.dispose();
    }
    if (!(object instanceof THREE.Mesh)) return;
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (!object.geometry.userData.cached) object.geometry.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (kit.owns(material)) continue;
      // (A copy shares its pictures with its original, which lets them go.)
      if (material.userData.seaCopy) { material.dispose(); continue; }
      for (const value of Object.values(material)) if (value instanceof THREE.Texture && !value.userData.shared) value.dispose();
      material.dispose();
    }
  });
}
