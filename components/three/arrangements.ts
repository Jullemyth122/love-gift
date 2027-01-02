// Turns a FlowerSpec into a staged arrangement: a hand-tied bouquet, a glass vase, a pond, or a single stem.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { castPlaces, standAside, colorFor, heldColor, mix, themeColor, toneFor, type CharacterHold, type ColorName, type FlowerForm, type FlowerKind, type FlowerSpec, type PetalFinish, type Robot, type Surface, type Tone } from "@/lib/flower-spec";
import { createPetalFinishTextures, finishVariantCount } from "./petal-textures";
import {
  branchRelief, branchTexture, crinkleTexture, leafRelief, leafTexture, marbleTexture, paint, paperTexture, petalGeometry, petalRelief, petalTexture, printTexture, stemRelief, stemTexture,
  random, ribbonGeometry, roseLeafGeometry, toothedLeafGeometry, twineTexture, type Print,
} from "./flora";
import { budGeometry, daisyDiscRelief, daisyDiscTexture, flowerHead, FLOATING_BLOSSOMS, formScale, HERO_ROSE, headScale, headVariants, makeLiveSheddingFlowerHead, stemWeight, heartLeafGeometry, lilyPadTexture, seedHeadRelief, seedHeadTexture, strapLeafGeometry, waterNormal, type FlowerHead, type HeadPart } from "./heads";
import { createPappusMaterials, dandelionBudGeometry, dandelionLeafGeometry, makeLiveSheddingDandelionHead, pappusFeatherTexture, yellowDandelionHead } from "./dandelion";
import { droplets, lilyPadGeometry, lilyPadSurface, shoreline, waterSurface } from "./water";
import { moonPond } from "./moonpond";
import { drench, reef } from "./undersea";
import { photoBouquet } from "./photo-bouquet";
import { coneCup } from "./cone-cup";
import { flowerBox } from "./flower-box";
import { christmasGift } from "./christmas";
import { christmasDioramaArrangement } from "./christmas-dioramas/dioramaRegistry";
import { buildHolidayTreeArrangement } from "./holiday-tree";
import { buildHeroOakTree } from "./hero-oak";
import { decorateLuminousBloom, luminousPortrait } from "./luminous";
import { lanternHillside } from "./lanternHill";
import { buildVanGoghBloom, buildVanGoghLeaf, VAN_GOGH_1888_SLOTS, vanGoghSlotFlower } from "./vangogh-blooms";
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
  /** Optional async readiness promise for GLB-backed scenes (awaited by GiftWorld.renderAt and toonSweep). */
  ready?: Promise<void>;
  /** Optional strict camera bounds (e.g. enclosed indoor rooms that keep the camera inside the walls). */
  cameraLimits?: {
    minZoom?: number;
    maxZoom?: number;
    maxTurn?: number;
    minTilt?: number;
    maxTilt?: number;
    panScale?: number;
    maxDistance?: number;
  };
};

/** The ribbon a florist would tie on each color of flower when none is asked for. */
const themeRibbons: Record<Exclude<ColorName, "white">, string> = {
  red: "#7c1023", pink: "#d0577f", lavender: "#6f4fa0", blue: "#1d3765", yellow: "#c98a12", orange: "#b9531d",
};

/* ---------- Shared materials and geometry, reused across rebuilds ---------- */

type OpticsUniforms = {
  photo: { value: number };
  fresnel: { value: number };
  night: { value: number };
  crystal: { value: number };
  prism: { value: number };
  biolum: { value: number };
  fluorescent: { value: number };
  fluorescentTint: { value: number };
  lantern: { value: number };
  time: { value: number };
  glowHue: { value: THREE.Color };
  pointer: { value: THREE.Vector2 };
  pointerActive: { value: number };
};

/**
 * Light through a thin leaf or petal (with zero extra draw calls!):
 *  · Leaves: backlit chlorophyll photosynthesis subsurface scattering + optional crystal ice-blue moonlit rim!
 *  · Petals: soft backlit translucency + Fresnel rim + 4 universal luminous modes:
 *      - crystaldew: pearlescent-lilac inner heart radiance + cool electric sapphire rim on ruffled edges
 *      - prism: spectral rainbow chromatic dispersion hugging curled petal rims, tips & throat veins
 *      - biolum: self-luminous neon petals with velvety dark folds & electric glowing rims/veins
 *      - lantern: warm golden candle-bulb glow pouring from inside each flower cup through translucent petals
 */
function translucent<M extends THREE.MeshStandardMaterial>(
  material: M,
  strength: number,
  kind: "leaf" | "petal" = "petal",
  optics?: OpticsUniforms,
) {
  const photo = optics?.photo ?? { value: 0 };
  const fresnel = optics?.fresnel ?? { value: 0 };
  const night = optics?.night ?? { value: 0 };
  const crystal = optics?.crystal ?? { value: 0 };
  const prism = optics?.prism ?? { value: 0 };
  const biolum = optics?.biolum ?? { value: 0 };
  const fluorescent = optics?.fluorescent ?? { value: 0 };
  const fluorescentTint = optics?.fluorescentTint ?? { value: 0 };
  const lantern = optics?.lantern ?? { value: 0 };
  const time = optics?.time ?? { value: 0 };
  const glowHue = optics?.glowHue ?? { value: new THREE.Color("#a87aff") };
  const pointer = optics?.pointer ?? { value: new THREE.Vector2(0, 0) };
  const pointerActive = optics?.pointerActive ?? { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.uPhoto = photo;
    shader.uniforms.uFresnel = fresnel;
    shader.uniforms.uNightOpt = night;
    shader.uniforms.uCrystal = crystal;
    shader.uniforms.uPrism = prism;
    shader.uniforms.uBiolum = biolum;
    shader.uniforms.uFluorescent = fluorescent;
    shader.uniforms.uFluorescentTint = fluorescentTint;
    shader.uniforms.uLantern = lantern;
    shader.uniforms.uOptTime = time;
    shader.uniforms.uGlowHue = glowHue;
    shader.uniforms.uPointer = pointer;
    shader.uniforms.uPointerActive = pointerActive;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vOptUv;\nvarying vec3 vOptPos;\nvarying vec3 vOptWorldN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOptUv = uv;\nvOptPos = position;\nvOptWorldN = normalize( mat3( modelMatrix ) * objectNormal );");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uPhoto;\nuniform float uFresnel;\nuniform float uNightOpt;\nuniform float uCrystal;\nuniform float uPrism;\nuniform float uBiolum;\nuniform float uFluorescent;\nuniform float uFluorescentTint;\nuniform float uLantern;\nuniform float uOptTime;\nuniform vec3 uGlowHue;\nuniform vec2 uPointer;\nuniform float uPointerActive;\nvarying vec2 vOptUv;\nvarying vec3 vOptPos;\nvarying vec3 vOptWorldN;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      {
        vec3 optN = normalize( geometryNormal );
        vec3 optV = normalize( geometryViewDir );
        float ndv = abs( dot( optN, optV ) );
        float rim = pow( clamp( 1.0 - ndv, 1e-4, 1.0 ), ${kind === "leaf" ? "2.3" : "2.0"} );
        #if NUM_DIR_LIGHTS > 0
          vec3 toLight = directionalLights[ 0 ].direction;
          float behind = saturate( dot( -optN, toLight ) );
          float facing = pow( clamp( dot( -optV, toLight ), 1e-4, 1.0 ), 2.6 );
          ${kind === "leaf"
            ? `vec3 chloro = mix( vec3( 0.52, 0.78, 0.22 ), vec3( 0.34, 0.78, 0.86 ), uNightOpt );
               float sss = ( behind * 0.78 + 0.22 ) * ( 0.22 + 0.88 * facing );
               reflectedLight.directDiffuse += mix( diffuseColor.rgb, chloro, 0.38 + 0.28 * uPhoto ) * directionalLights[ 0 ].color * sss * ( ${strength.toFixed(3)} + uPhoto * 0.52 );
               reflectedLight.indirectDiffuse += chloro * rim * ( 0.1 + uPhoto * 0.28 + uFresnel * 0.38 );
               if ( uCrystal > 0.01 && uLantern < 0.5 ) {
                 float topSapphire = smoothstep( -0.10, 0.80, vOptWorldN.y );
                 reflectedLight.directDiffuse *= mix( 1.0, 0.72, uCrystal );
                 reflectedLight.indirectDiffuse += vec3( 0.08, 0.34, 0.92 ) * ( pow( rim, 1.85 ) * 0.52 + topSapphire * 0.16 ) * uCrystal;
               }
               if ( uLantern > 0.01 ) {
                 float leafWarm = smoothstep( 0.25, 0.96, vOptUv.y );
                 vec3 lanternRim = mix( vec3( 0.72, 0.46, 0.16 ), vec3( 0.16, 0.42, 0.84 ), uCrystal );
                 reflectedLight.directDiffuse *= mix( 1.0, 0.78, uLantern );
                 reflectedLight.indirectDiffuse += lanternRim * ( 0.08 + 0.22 * leafWarm + 0.36 * pow( rim, 1.8 ) ) * uLantern * 0.48;
               }`
            : `reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * behind * ( 0.28 + 0.78 * facing ) * ( ${strength.toFixed(3)} + uFresnel * 0.42 );
               vec3 irid = mix( vec3( 1.0, 0.96, 0.88 ), 0.55 + 0.45 * cos( vec3( 0.0, 2.1, 4.2 ) + rim * 4.5 ), uFresnel * 0.55 );
               reflectedLight.indirectDiffuse += mix( diffuseColor.rgb, irid, 0.55 ) * rim * ( 0.12 + uFresnel * 0.78 );`
          }
        #else
          reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * ( 0.08 + uFresnel * 0.55 );
        #endif
        ${kind === "petal" ? `
          // 1. Crystal Dew Fine-Art Studio Lighting (Reference Image 1!): dramatic electric cobalt-sapphire outer-petal wash,
          //    rich sculptural midnight-pearl shadow folds, and intense warm white-lilac radiance deep inside the crystal chalice!
          if ( uCrystal > 0.01 ) {
            float rXZ = length( vOptPos.xz );
            float innerMask = smoothstep( 0.34, 0.03, rXZ ) * smoothstep( 0.06, 0.44, vOptPos.y + 0.10 );
            float coreBloom = pow( innerMask, 1.55 );
            // Vivid electric cobalt-sapphire rim & grazing wash across upper-left & upper-right ruffled margins (Reference 1!)
            vec3 sapDirA = normalize( vec3( -0.78 + uPointer.x * 0.24, 0.66 + uPointer.y * 0.12, -0.14 ) );
            vec3 sapDirB = normalize( vec3( 0.80 + uPointer.x * 0.18, 0.48, -0.22 ) );
            float sapWrap = max( saturate( dot( vOptWorldN, sapDirA ) ), saturate( dot( vOptWorldN, sapDirB ) ) * 0.82 );
            float outerPetal = smoothstep( 0.15, 0.48, rXZ );
            float tipFrill = smoothstep( 0.36, 1.0, vOptUv.y );
            vec3 electricSapphire = vec3( 0.04, 0.42, 1.65 ) * ( pow( rim, 1.35 ) * ( 0.45 + 0.95 * tipFrill ) + pow( sapWrap, 1.6 ) * outerPetal * 0.72 * ( 0.3 + 0.7 * tipFrill ) );
            vec3 pearlHeart = mix( vec3( 1.24, 0.92, 1.26 ), vec3( 1.52, 1.38, 1.58 ), innerMask ) * coreBloom * 1.45;
            // Subtle warm blush-rose reflection on drooping underside guard petals against deep velvety shadows
            float underWarm = smoothstep( 0.18, -0.50, vOptWorldN.y ) * outerPetal * ( 1.0 - tipFrill * 0.55 );
            vec3 underTint = vec3( 0.38, 0.22, 0.28 ) * underWarm * 0.44;
            reflectedLight.directDiffuse *= mix( 1.0, 0.42, uCrystal );
            reflectedLight.indirectDiffuse *= mix( 1.0, 0.38, uCrystal );
            totalEmissiveRadiance += ( pearlHeart + electricSapphire + underTint ) * uCrystal;
          }
          // 2. Prismatic Optical Dispersion Mode (Reference Image 2!): pure velvety matte alabaster petals with
          //    RAZOR-VIVID saturated spectral rainbow ribbons strictly hugging curled margins, fluted midrib & flaring tips!
          if ( uPrism > 0.01 ) {
            float edgeDist = abs( vOptUv.x * 2.0 - 1.0 );
            // Tight, razor-crisp chromatic dispersion ribbon strictly along petal margins (leaves interior silky pure white!)
            float sideRibbon = smoothstep( 0.74, 0.985, edgeDist );
            float tipFlame = smoothstep( 0.80, 1.0, vOptUv.y ) * smoothstep( 0.32, 0.96, edgeDist + 0.28 );
            float midrib = exp( -pow( ( vOptUv.x - 0.5 ) * 11.5, 2.0 ) ) * smoothstep( 0.88, 0.04, vOptUv.y ) * smoothstep( 0.04, 0.18, vOptUv.y );
            float throatGlow = smoothstep( 0.19, 0.0, vOptUv.y );
            float dispersionMask = clamp( sideRibbon * ( 0.88 + 0.65 * rim ) + tipFlame * 1.05 + midrib * 0.75 + pow( rim, 3.0 ) * 0.35, 0.0, 1.25 );
            // High-purity spectral dispersion across the narrow edge (red -> orange -> gold -> emerald -> cyan -> blue -> violet!)
            float angleShift = uPointer.x * 1.35 + uPointer.y * 0.55;
            float specCoord = ( 1.0 - edgeDist ) * 7.8 + vOptUv.y * 2.4 + ( 1.0 - ndv ) * 1.8 + angleShift - uOptTime * 0.16;
            vec3 spectrum = 0.5 + 0.5 * cos( vec3( 0.0, 2.09439, 4.18879 ) + specCoord * 1.55 );
            // Steep contrast curve keeps every rainbow band vivid & pure without washing into pastel white!
            spectrum = pow( clamp( spectrum, 0.0, 1.0 ), vec3( 2.15 ) ) * 2.15;
            vec3 chartreuseThroat = vec3( 0.58, 1.28, 0.22 ) * throatGlow * 0.72;
            // Suppress default pale-petal warm emissive in prism mode so the alabaster body stays sculptural cool-silver white!
            totalEmissiveRadiance *= mix( 1.0, 0.12, uPrism );
            reflectedLight.directDiffuse *= mix( 1.0, 0.66, uPrism );
            reflectedLight.indirectDiffuse *= mix( 1.0, 0.52, uPrism );
            totalEmissiveRadiance += ( spectrum * dispersionMask * 0.95 + chartreuseThroat ) * uPrism;
          }
          // 3. Sculptural Bioluminescent & Fluorescent Botanical Radiance:
          //    Preserves 100% of deep 3D velvety shadow folds between petals! Light pours ONLY from the deep inner chalice,
          //    delicate glowing botanical veins, and thin translucent grazing rims — ZERO chalky flat white-out fog!
          if ( uBiolum > 0.01 ) {
            float breath = 0.94 + 0.06 * sin( uOptTime * 1.45 + vOptPos.y * 2.1 + uPointer.x * 1.1 );
            float rCenter = length( vOptPos.xz );
            // Deep throat luminescence tucked inside the cupped chalice (lets outer petals cast dramatic 3D shadows!)
            float innerHeart = smoothstep( 0.36, 0.02, rCenter ) * smoothstep( -0.04, 0.30, vOptPos.y + 0.06 );
            // Fine translucent botanical veins branching along each petal
            float veinWave = abs( sin( ( vOptUv.x - 0.5 ) * 24.0 + sin( vOptUv.y * 5.5 ) * 0.55 ) );
            float veins = pow( clamp( 1.0 - veinWave, 0.0, 1.0 ), 5.5 ) * smoothstep( 0.96, 0.14, vOptUv.y ) * smoothstep( 0.02, 0.16, vOptUv.y );
            float velvetRim = pow( rim, 2.65 ) * mix( 0.48, 0.68, uFluorescent );
            float tipEdge = smoothstep( 0.72, 1.0, vOptUv.y ) * pow( rim, 1.55 ) * mix( 0.16, 0.26, uFluorescent );

            // Per-petal fluorescence: preserve EACH flower's own true petal pigment when uFluorescentTint < 0.5
            // (so "Fluorescent red roses and wildflowers under the green aurora" glows BLAZING RED on roses
            //  and vivid yellow/pink/violet on wildflowers!) and only tint pale/neutral petals toward uGlowHue
            // when uFluorescentTint > 0.5 (e.g. "fluorescent green flowers")!
            float maxC = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
            float minC = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
            float petalSat = ( maxC - minC ) / max( maxC, 0.001 );
            float petalLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
            vec3 selfNeon = clamp( mix( vec3( petalLuma ), diffuseColor.rgb, 1.65 ) * 1.38, 0.0, 1.95 );
            float useGlobalTint = clamp( uFluorescentTint + ( 1.0 - smoothstep( 0.06, 0.22, petalSat ) ) * mix( 0.42, 0.22, uFluorescent ), 0.0, 1.0 );
            vec3 targetFluoro = mix( selfNeon, uGlowHue, useGlobalTint );

            vec3 deepBody = mix( diffuseColor.rgb, targetFluoro * 0.34, mix( 0.26, 0.78, uFluorescent ) );
            vec3 coreHue = mix( diffuseColor.rgb, targetFluoro, mix( 0.58, 0.94, uFluorescent ) );
            vec3 rimHue = mix( coreHue, mix( vec3( 0.86, 0.94, 1.0 ), clamp( targetFluoro * 1.22 + vec3( 0.06 ), 0.0, 1.9 ), uFluorescent ), 0.28 );

            // Suppress flat diffuse over-exposure so every folded petal curve reads with crisp macro contrast!
            float shadePreserve = mix( 1.0, mix( 0.62, 0.42, uFluorescent ), uBiolum );
            totalEmissiveRadiance *= mix( 1.0, mix( 0.24, 0.06, uFluorescent ), uBiolum );
            reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, reflectedLight.directDiffuse * deepBody * 1.35, uFluorescent * uBiolum ) * shadePreserve;
            reflectedLight.indirectDiffuse *= mix( 1.0, mix( 0.52, 0.24, uFluorescent ), uBiolum );
            reflectedLight.indirectDiffuse += deepBody * ( 0.08 + 0.14 * ndv ) * uFluorescent * uBiolum;

            // Focused artistic radiance: dark folded outer petals + glowing inner heart + glowing veins + crisp luminous rim!
            vec3 artGlow = coreHue * ( innerHeart * mix( 0.58, 0.88, uFluorescent ) + veins * mix( 0.14, 0.34, uFluorescent ) )
                         + rimHue * ( velvetRim + tipEdge ) * mix( 0.42, 0.56, uFluorescent );
            totalEmissiveRadiance += artGlow * breath * uBiolum;
          }
          // 4. Lantern-Lit Twilight Mode (Reference Image 4!): intense warm incandescent fairy-bulb radiance shining
          //    from deep inside the open cup bowl, while outer rounded petal backs stay crisp cool blue-hour ivory!
          if ( uLantern > 0.01 ) {
            float innerFace = gl_FrontFacing ? 0.28 : 1.0;
            float cupDepth = pow( clamp( 1.0 - vOptUv.y * 1.32, 0.0, 1.0 ), 1.95 );
            float hotCore = pow( clamp( 1.0 - vOptUv.y * 1.85, 0.0, 1.0 ), 2.4 ) * innerFace;
            float flicker = 0.96 + 0.04 * sin( uOptTime * 2.4 + vOptPos.x * 7.0 + vOptPos.z * 5.0 );
            vec3 warmBulb = vec3( 1.45, 0.94, 0.36 ) * ( cupDepth * 0.78 * ( 0.36 + 0.64 * innerFace ) ) + vec3( 1.65, 1.28, 0.64 ) * hotCore * 0.72;
            // Cool blue-hour twilight moonlight grazing the upper curved tulip lips!
            vec3 duskTip = vec3( 0.24, 0.34, 0.54 ) * smoothstep( 0.44, 1.0, vOptUv.y ) * ( 0.18 + 0.45 * pow( rim, 1.7 ) );
            totalEmissiveRadiance *= mix( 1.0, 0.22, uLantern );
            reflectedLight.directDiffuse *= mix( 1.0, 0.52, uLantern );
            reflectedLight.indirectDiffuse *= mix( 1.0, 0.58, uLantern );
            totalEmissiveRadiance += ( warmBulb * flicker + duskTip ) * uLantern;
          }
        ` : ""}
      }`);
  };
  material.customProgramCacheKey = () => `translucent-v3:${kind}:${strength}`;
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
  const material = new THREE.MeshPhysicalMaterial({ color: "#28343e", roughness: 0.02, metalness: 0, ior: 1.333, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, depthWrite: false, envMapIntensity: 3.2 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float ndv = saturate( dot( normalize( normal ), normalize( vViewPosition ) ) );
      float fresnel = 0.02 + 0.98 * pow( clamp( 1.0 - ndv, 1e-4, 1.0 ), 3.4 );
      vec3 safeLight = clamp( outgoingLight, vec3( 0.0 ), vec3( 8.0 ) );
      float shine = max( max( safeLight.r, safeLight.g ), safeLight.b );
      gl_FragColor = vec4( safeLight, clamp( 0.06 + fresnel * 0.78 + smoothstep( 0.42, 1.1, shine ) * 0.85, 0.0, 0.96 ) );`);
  };
  material.customProgramCacheKey = () => "water-drop-v3";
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
    const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mesh.isMesh || !(firstMat as THREE.Material | undefined)?.userData?.petal) return;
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
    // Delicate realistic micro-dewdrop sitting flush with surface tension on the petal (never oversized!)
    const r = (0.015 + rnd() * 0.019) * bloomScale;
    q.setFromUnitVectors(up, normal);
    m.compose(p.addScaledVector(normal, r * 0.06), q, size.set(r, r * 0.54, r)).premultiply(toBloom);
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
  const groupedPetalGeos = new Map<string, THREE.BufferGeometry>();
  let activePetalFinish: PetalFinish | undefined;
  let activeFinishSeed = 17;
  let petalBloomCounter = 0;
  const pappuses = new Map<string, { rays: THREE.MeshStandardMaterial; pappus: THREE.MeshStandardMaterial }>();
  const textures = {
    leaf: leafTexture(), leafRelief: leafRelief(), paper: paperTexture(), relief: petalRelief(), marble: marbleTexture(),
    water: waterNormal(), pad: lilyPadTexture(), seeds: seedHeadTexture(), seedsRelief: seedHeadRelief(),
    daisy: daisyDiscTexture(), daisyRelief: daisyDiscRelief(), stem: stemTexture(), stemRelief: stemRelief(),
    branch: branchTexture(), branchRelief: branchRelief(),
    crinkle: crinkleTexture(), twine: twineTexture(), pappus: pappusFeatherTexture(),
  };
  textures.water.repeat.set(3, 3);
  Object.values(textures).forEach(t => { t.userData.shared = true; });
  const falls = fallsTexture(); falls.userData.shared = true;
  const padSurface = lilyPadSurface(); padSurface.userData.shared = true;
  const grassMap = grassTexture(); grassMap.userData.shared = true;
  const petalMaps: THREE.Texture[] = [];
  const wind = { value: 0 };
  const photoBoost = { value: 0 }, fresnelBoost = { value: 0 }, nightMode = { value: 0 };
  const crystalBoost = { value: 0 }, prismBoost = { value: 0 }, biolumBoost = { value: 0 }, fluorescentBoost = { value: 0 }, fluorescentTintBoost = { value: 0 }, lanternBoost = { value: 0 };
  const luminousTime = { value: 0 }, luminousHue = { value: new THREE.Color("#a87aff") };
  const pointer = { value: new THREE.Vector2(0, 0) }, pointerActive = { value: 0 };
  const optics: OpticsUniforms = {
    photo: photoBoost, fresnel: fresnelBoost, night: nightMode,
    crystal: crystalBoost, prism: prismBoost, biolum: biolumBoost, fluorescent: fluorescentBoost, fluorescentTint: fluorescentTintBoost, lantern: lanternBoost,
    time: luminousTime, glowHue: luminousHue, pointer, pointerActive,
  };

  // (Leaves let sunlight pass straight through chlorophyll — dressed with 512px botanical venation & 3D bump relief so every leaf catches light realistically!)
  const green = keep(translucent(new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: textures.leaf, bumpMap: textures.leafRelief, bumpScale: 0.85, vertexColors: true, roughness: 0.44, clearcoat: 0.28, clearcoatRoughness: 0.38, side: THREE.DoubleSide }), 0.42, "leaf", optics));
  // A living stem: lengthwise ridges in greens, a little bump, and the faint gloss of a fresh stalk.
  const stemSkin = keep(new THREE.MeshPhysicalMaterial({
    color: "#ffffff", map: textures.stem, bumpMap: textures.stemRelief, bumpScale: 0.55, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.5,
  }));
  // A realistic living rose cane / botanical branch: fibrous olive-moss bark with sun-blushed russet mottling & lenticels.
  const branchSkin = keep(new THREE.MeshPhysicalMaterial({
    color: "#ffffff", map: textures.branch, bumpMap: textures.branchRelief, bumpScale: 1.65, roughness: 0.64, clearcoat: 0.14, clearcoatRoughness: 0.52,
  }));
  // Sun-blushed crimson-russet rose prickle / thorn.
  const thorn = keep(new THREE.MeshPhysicalMaterial({
    color: "#6b2b22", roughness: 0.52, clearcoat: 0.2, clearcoatRoughness: 0.42,
  }));
  const parts: Record<Exclude<HeadPart, "petal" | "pappusRays" | "pappus">, THREE.Material> = {
    green, stem: stemSkin,
    // A tree's flowering branch: grey-brown bark with tactile woody bark relief, never the green of a fresh stalk.
    bark: keep(new THREE.MeshStandardMaterial({ color: "#6d5444", bumpMap: textures.branchRelief, bumpScale: 1.75, roughness: 0.88 })),
    pod: keep(new THREE.MeshStandardMaterial({ color: "#c2c96d", roughness: 0.6 })),
    stamen: keep(new THREE.MeshStandardMaterial({ color: "#f0c64a", roughness: 0.5 })),
    anther: keep(new THREE.MeshStandardMaterial({ color: "#93451a", roughness: 0.7 })),
    // Florets read as raised and individual thanks to the relief map.
    disc: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", map: textures.seeds, bumpMap: textures.seedsRelief, bumpScale: 2.2, roughness: 0.82 })),
    center: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", map: textures.daisy, bumpMap: textures.daisyRelief, bumpScale: 1.6, roughness: 0.7 })),
    // Dandelion seedhead anatomy: pitted ochre-sage receptacle, toasted brown achenes, and warm ivory capillary beaks.
    dandelionCore: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.86 })),
    achene: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.72 })),
    beak: keep(new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.55, emissive: new THREE.Color("#f7efe0"), emissiveIntensity: 0.16 })),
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
    branch: branchSkin,
    thorn,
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
    blade: keep(swayingGrass(wind, photoBoost, nightMode, pointer, pointerActive)),
    /** Seconds of wind, shared by every blade of grass; an arrangement's animate() moves it on. */
    wind,
    /** Reactive botanical optics & pointer uniforms (zero extra draw calls): photosynthesis SSS, Fresnel rim, crystal dew, prism, biolum, fluorescent, lantern glow & cursor breeze! */
    photoBoost, fresnelBoost, nightMode, crystalBoost, prismBoost, biolumBoost, fluorescentBoost, fluorescentTintBoost, lanternBoost, luminousTime, luminousHue, pointer, pointerActive,
    earth: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })),
    pebble: keep(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.7, clearcoat: 0.25, clearcoatRoughness: 0.45 })),
    cattail: keep(new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.9 })),
    lilyPad: keep(new THREE.MeshPhysicalMaterial({ map: padSurface, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide })),
    /** A drop of dew or rain on a petal: clear water, a bright highlight and the sky in it. */
    dew: keep(waterDrop()),
    setPetalFinish(finish: PetalFinish | undefined, seed = 17) {
      activePetalFinish = finish;
      activeFinishSeed = seed;
      petalBloomCounter = 0;
    },
    petalFinish() {
      return activePetalFinish;
    },
    petal(tone: Tone, variant = 0) {
      const finish = activePetalFinish;
      const slots = finish ? finishVariantCount(finish) : 1;
      const v = slots > 1 ? ((variant % slots) + slots) % slots : 0;
      // Bucket seed for randomized finish so distinct prompts generate unique randomized combos while keeping cache bounded!
      const seedBucket = finish === "randomized" ? Math.abs(activeFinishSeed) % 12 : 0;
      const key = `${tone.base}|${tone.body}|${tone.edge}|${finish ?? "classic"}|${v}|${seedBucket}`;
      if (!petals.has(key)) {
        if (finish) {
          const built = createPetalFinishTextures(tone, finish, v, 37 + seedBucket * 97 + v * 41);
          petalMaps.push(built.map, built.bumpMap);
          const material = translucent(new THREE.MeshPhysicalMaterial({
            color: "#ffffff",
            map: built.map,
            bumpMap: built.bumpMap,
            bumpScale: built.bumpScale,
            vertexColors: true,
            roughness: built.roughness,
            metalness: built.metalness,
            sheen: built.sheen,
            sheenRoughness: built.sheenRoughness,
            sheenColor: new THREE.Color(tone.sheen),
            clearcoat: built.clearcoat,
            clearcoatRoughness: built.clearcoatRoughness,
            alphaTest: built.alphaTest,
            side: THREE.DoubleSide,
            emissive: built.emissive,
            emissiveIntensity: built.emissiveIntensity,
          }), finish === "broken" || finish === "pressed" ? 0.35 : 0.55, "petal", optics);
          material.userData.petal = true;
          petals.set(key, keep(material));
        } else {
          const map = petalTexture(tone); petalMaps.push(map);
          // A white or ivory petal glows warm in its folds, where a colored one just deepens: shaded like the others, it
          // turns a dusty grey. Pale petals get a stronger warm glow so their shadows read cream.
          const body = new THREE.Color(tone.body), pale = body.r * 0.3 + body.g * 0.59 + body.b * 0.11 > 0.85;
          // Thin petals let the light through and catch an optical Fresnel rim (iridescent when asked).
          const material = translucent(new THREE.MeshPhysicalMaterial({
            color: "#ffffff", map, bumpMap: textures.relief, bumpScale: 0.6, vertexColors: true,
            roughness: 0.6, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(tone.sheen), side: THREE.DoubleSide,
            // A faint glow of the petal's own color: the soft, lit-from-within look of real petals.
            emissive: pale ? new THREE.Color("#fff3dc") : body.clone().lerp(new THREE.Color("#ffffff"), 0.25), emissiveIntensity: pale ? 0.26 : 0.07,
          }), 0.55, "petal", optics);
          material.userData.petal = true;
          petals.set(key, keep(material));
        }
      }
      return petals.get(key)!;
    },
    /** Returns 1 material for uniform finishes, or an array of cached finish variants for petal-by-petal finishes (`broken`, `marbled`, `randomized`). */
    petalMaterials(tone: Tone): THREE.MeshPhysicalMaterial | THREE.MeshPhysicalMaterial[] {
      const finish = activePetalFinish;
      const slots = finish ? finishVariantCount(finish) : 1;
      if (slots <= 1) return this.petal(tone, 0);
      return Array.from({ length: slots }, (_, i) => this.petal(tone, i));
    },
    /** Shallow BufferGeometry sharing GPU vertex attributes with per-petal material groups for zero-overhead petal-by-petal textures! */
    groupedPetalGeometry(baseGeo: THREE.BufferGeometry, slotCount: number, bloomIdx: number) {
      const ranges = baseGeo.userData.petalRanges as { start: number; count: number }[] | undefined;
      if (!ranges || ranges.length < 2 || slotCount <= 1) return baseGeo;
      const perm = Math.abs(bloomIdx) % 4;
      const key = `${baseGeo.uuid}:${slotCount}:${perm}`;
      const existing = groupedPetalGeos.get(key);
      if (existing) return existing;
      const g = new THREE.BufferGeometry();
      if (baseGeo.index) g.setIndex(baseGeo.index);
      for (const [name, attr] of Object.entries(baseGeo.attributes)) g.setAttribute(name, attr);
      if (baseGeo.boundingBox) g.boundingBox = baseGeo.boundingBox.clone();
      if (baseGeo.boundingSphere) g.boundingSphere = baseGeo.boundingSphere.clone();
      const rnd = random(131 + perm * 59 + ranges.length * 17);
      for (let i = 0; i < ranges.length; i++) {
        const r = ranges[i];
        const slot = (i + perm + Math.floor(rnd() * slotCount)) % slotCount;
        g.addGroup(r.start, r.count, slot);
      }
      g.userData.cached = true;
      g.userData.petalRanges = ranges;
      groupedPetalGeos.set(key, g);
      return g;
    },
    nextBloomIndex() {
      return petalBloomCounter++;
    },
    pappusFeather: textures.pappus,
    dandelion(tone: Tone) {
      const key = tone.body + tone.edge;
      if (!pappuses.has(key)) {
        const mats = createPappusMaterials(tone, textures.pappus, optics);
        keep(mats.rays); keep(mats.pappus);
        pappuses.set(key, mats);
      }
      return pappuses.get(key)!;
    },
    part: (part: Exclude<HeadPart, "petal" | "pappusRays" | "pappus">) => parts[part],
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
      groupedPetalGeos.clear();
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
/**
 * Ghost-of-Tsushima / BOTW-inspired GPU instanced swaying grass material:
 * - True world-space rolling diagonal wind waves (two interfering fronts + fine tip flutter) bending blades
 *   parabolically with arc-length drop so blades bow smoothly instead of shearing stiffly.
 * - Luminous wind-wave sun-shimmer crests + soft upward-biased normal shading + natural backlit chlorophyll glow.
 * Tens of thousands of blades render in one GPU draw call with zero per-frame CPU work.
 */
function swayingGrass(
  wind: { value: number },
  photoBoost: { value: number } = { value: 0 },
  nightMode: { value: number } = { value: 0 },
  pointer: { value: THREE.Vector2 } = { value: new THREE.Vector2(0, 0) },
  pointerActive: { value: number } = { value: 0 },
) {
  // Velvety matte roughness (0.86) stops 1px specular firefly flickering on swaying blades while sunlit diffuse wave crests carry the glow!
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  // Mesh toon inks the flowers, not every blade of a lawn.
  material.userData.quietInk = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind;
    shader.uniforms.uPhoto = photoBoost;
    shader.uniforms.uNightGrass = nightMode;
    shader.uniforms.uGrassPointer = pointer;
    shader.uniforms.uGrassPtrActive = pointerActive;
    shader.vertexShader = `uniform float uWind;\nuniform vec2 uGrassPointer;\nuniform float uGrassPtrActive;\nvarying vec3 vBlade;\nvarying float vWave;\n${shader.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
      float hFrac = clamp( position.y / 0.28, 0.0, 1.0 );
      vBlade = vec3( 0.5, hFrac, 0.0 );
      vWave = 0.35;
      #ifdef USE_INSTANCING
        vec2 wPos = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xz;
        vec2 at = instanceMatrix[3].xz;
        // Rolling diagonal wind-wave fronts sweeping smoothly across the entire meadow & hills
        vec2 wDir = vec2( -0.841, 0.541 );
        float warp = 0.62 * sin( wPos.x * 0.24 - wPos.y * 0.28 - uWind * 0.42 );
        float w1 = sin( dot( wPos, wDir ) * 0.54 - uWind * 1.38 + warp );
        float w2 = sin( dot( wPos, vec2( 0.46, 0.888 ) ) * 0.35 - uWind * 0.86 );
        float wave = clamp( 0.5 + 0.36 * w1 + 0.16 * w2, 0.0, 1.0 );
        // Spatially coherent breeze flutter (low enough spatial frequency that adjacent 1px blades sway together without strobing!)
        float flutter = sin( uWind * 2.15 + wPos.x * 1.85 - wPos.y * 1.55 ) * 0.075;
        // Mouse cursor breeze sweep: parting grass gently wherever the cursor glides!
        vec2 ptrWorld = vec2( uGrassPointer.x * 3.6, -uGrassPointer.y * 2.4 + 0.6 );
        vec2 fromPtr = wPos - ptrWorld;
        float ptrDist = length( fromPtr );
        float ptrPush = exp( -ptrDist * ptrDist * 0.38 ) * uGrassPtrActive * 0.14;
        vec2 ptrDir = ptrDist > 0.01 ? fromPtr / ptrDist : vec2( 0.0, -1.0 );
        float bend = hFrac * hFrac;
        float push = ( 0.16 + 0.84 * wave * wave + flutter ) * 0.10;
        // Project world wind + mouse breeze into instance local XZ without matrix inversion (fast & WebGL1/2-safe!)
        vec3 wVec = vec3( wDir.x * push + ptrDir.x * ptrPush, 0.0, wDir.y * push + ptrDir.y * ptrPush );
        float sx2 = max( dot( instanceMatrix[0].xyz, instanceMatrix[0].xyz ), 0.0001 );
        float sz2 = max( dot( instanceMatrix[2].xyz, instanceMatrix[2].xyz ), 0.0001 );
        transformed.x += ( dot( instanceMatrix[0].xyz, wVec ) / sx2 ) * bend;
        transformed.z += ( dot( instanceMatrix[2].xyz, wVec ) / sz2 ) * bend;
        // Arc-length preservation: blade bows smoothly downward as it leans into a gust
        transformed.y -= ( abs( push ) + ptrPush ) * bend * 0.34;
        vWave = wave;
        // Precision-safe per-blade organic hue & sun-patch variation (no sin*43758 precision flicker)
        vec3 hp = fract( vec3( at.xyx ) * 0.1031 );
        hp += dot( hp, hp.yzx + 33.33 );
        vBlade.x = fract( ( hp.x + hp.y ) * hp.z );
        vBlade.z = sin( wPos.x * 0.52 + 1.3 ) * sin( wPos.y * 0.44 - 0.4 );
      #endif`);
    shader.fragmentShader = `uniform float uPhoto;\nuniform float uNightGrass;\nvarying vec3 vBlade;\nvarying float vWave;\n${shader.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
      // Rich botanical hue variation + root ambient occlusion so blades melt naturally into the terrain
      float rootAO = mix( 0.58, 1.08, smoothstep( 0.0, 0.42, vBlade.y ) );
      diffuseColor.rgb *= mix( vec3( 0.80, 0.88, 0.78 ), vec3( 1.12, 1.10, 0.84 ), vBlade.x ) * ( 0.94 + 0.10 * vBlade.z ) * rootAO;`).replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        {
          float tip = smoothstep( 0.24, 1.0, vBlade.y );
          float back = pow( clamp( dot( -geometryViewDir, directionalLights[ 0 ].direction ), 1e-4, 1.0 ), 2.4 );
          vec3 chloro = mix( vec3( 0.50, 0.76, 0.24 ), vec3( 0.26, 0.62, 0.72 ), uNightGrass );
          // Smooth rolling wind-wave sunlit glow across bent blade crests (softly bounded so tips never bloom-strobe)
          float waveSheen = vWave * vWave * tip * ( 0.13 + 0.14 * uPhoto );
          reflectedLight.directDiffuse += mix( diffuseColor.rgb, chloro, 0.26 + 0.26 * uPhoto ) * directionalLights[ 0 ].color * ( ( 0.1 + 0.9 * back ) * tip * ( 0.30 + uPhoto * 0.38 ) + waveSheen );
          // Soft moonlit & nocturnal sky-bounce so grass in darkness stays lush velvety emerald instead of black triangles!
          if ( uNightGrass > 0.01 ) {
            reflectedLight.indirectDiffuse += mix( vec3( 0.035, 0.085, 0.065 ), vec3( 0.11, 0.21, 0.24 ), tip ) * uNightGrass * ( 0.65 + 0.35 * vWave );
          }
        }
      #endif`);
  };
  material.customProgramCacheKey = () => "swaying-grass-v3";
  return material;
}

/**
 * A whole field's grass: the same swaying blades, plus what a field needs. Each blade grows shorter as it nears the
 * camera (a lawn at the viewer's feet), so no blade by the lens looms like a tree, however the scene is turned. Gusts that brighten the
 * blades they pass show the wind rolling across the field. The occlusion pass can't see the sway or the settling, so
 * the blades it draws are kept out of it (noAO).
 */
export function fieldGrass(wind: { value: number }, photoBoost?: { value: number }, nightMode?: { value: number }) {
  const material = swayingGrass(wind, photoBoost, nightMode), sway = material.onBeforeCompile;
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
  if (form === "dandelion") group.userData.isDandelion = true;
  // A flowering branch (cherry blossom, jasmine…) is itself stem: its stem runs straight on into it, with no flower base.
  group.userData.branching = form === "blossom" || form === "twig";
  if (form) shape.scale.setScalar(formScale[form]);
  const special = (variant === HERO_ROSE && (kind === "rose" || kind === "peony" || kind === "lily") && !form) || (variant === FLOATING_BLOSSOMS && (form === "twig" || form === "blossom"));
  const shown = form === "dandelion" ? (variant % 3 + 3) % 3 : special ? variant : Math.max(0, Math.min(headVariants[kind] - 1, variant));
  const dand = form === "dandelion" ? kit.dandelion(tone) : null;
  const bloomIdx = kit.nextBloomIndex();
  for (const { part, geometry } of kit.head(kind, shown, form)) {
    let geo = geometry;
    let mat: THREE.Material | THREE.Material[];
    if (part === "pappusRays") {
      mat = dand!.rays;
    } else if (part === "pappus") {
      mat = dand!.pappus;
    } else if (part === "petal") {
      const pMats = kit.petalMaterials(tone);
      if (Array.isArray(pMats) && pMats.length > 1) {
        const grouped = kit.groupedPetalGeometry(geometry, pMats.length, bloomIdx);
        if (grouped !== geometry) {
          geo = grouped;
          mat = pMats;
        } else {
          mat = pMats[bloomIdx % pMats.length];
        }
      } else {
        mat = pMats;
      }
    } else {
      mat = kit.part(part);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.headPart = part;
    if (part === "pappus") {
      mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.userData.noAO = true; mesh.userData.quietInk = true; mesh.renderOrder = 1;
    } else {
      mesh.castShadow = true; mesh.receiveShadow = part === "petal" || part === "pappusRays";
    }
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
export function stemLeaf(kit: Kit, kind: FlowerKind) {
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
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, segments: number, r0: number, r1: number, radial = 8) {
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

/**
 * A sculpted living botanical branch tube: smoothly tapers from r0 to r1 with subtle fibrous cane undulation and
 * natural swollen leaf-node collars right where foliage emerges along `nodeTs`.
 */
function organicBranchTube(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  r0: number,
  r1: number,
  radial = 12,
  nodeTs: readonly number[] = [],
  organic = true,
) {
  const geometry = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const pos = geometry.attributes.position;
  const ring = new THREE.Vector3(), point = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, ring);
    let nodeSwell = 0;
    for (const nt of nodeTs) {
      const d = (t - nt) / 0.022;
      nodeSwell += 0.22 * Math.exp(-d * d);
    }
    const baseR = THREE.MathUtils.lerp(r0, r1, t) * (1 + nodeSwell);
    for (let j = 0; j <= radial; j++) {
      const angle = (j / radial) * Math.PI * 2;
      const rib = organic ? (1 + 0.032 * Math.sin(t * 29 + angle * 3) + 0.022 * Math.cos(t * 53 - angle * 2)) : 1;
      const k = i * (radial + 1) + j;
      point.fromBufferAttribute(pos, k).sub(ring).multiplyScalar(baseR * rib).add(ring);
      pos.setXYZ(k, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** A realistic recurved botanical rose prickle / thorn: flared oval base tapering into a gently hooked sharp point along +Y, hooking toward -Z. */
function thornGeometry() {
  const geo = new THREE.ConeGeometry(0.011, 0.056, 7, 6);
  geo.translate(0, 0.028, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const v = THREE.MathUtils.clamp(y / 0.056, 0, 1);
    // Elongate the base slightly lengthwise along the cane (Z) and hook the tip gracefully backward (-Z)
    const zScale = 1.65 - 0.75 * v;
    const xScale = 0.72 + 0.28 * v;
    const hook = -0.026 * v * v;
    pos.setXYZ(i, x * xScale, y, z * zScale + hook);
  }
  geo.computeVertexNormals();
  return geo;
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
export function neckOf(kit: Kit, pose: { position: THREE.Vector3; quaternion: THREE.Quaternion; userData?: Record<string, unknown> }, radius: number, length = 0.16) {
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
export function satinBow(kit: Kit, satin: THREE.Material, long = false, couture = false) {
  const bow = new THREE.Group();
  bow.userData.ribbonBow = true;
  for (const side of [-1, 1]) {
    // Each loop is drawn in the picture plane with its width running into depth, its far end turned toward the viewer
    // and dipping a little, so it stays in front of the flaring paper.
    const loop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.1, 0.09, 0), new THREE.Vector3(side * 0.24, 0.14, 0),
      new THREE.Vector3(side * 0.33, 0.08, 0), new THREE.Vector3(side * 0.31, -0.02, 0), new THREE.Vector3(side * 0.17, -0.035, 0),
    ], true);
    const loopMesh = new THREE.Mesh(ribbonGeometry(loop, couture ? 0.095 : 0.085, new THREE.Vector3(0, 0, 1)), satin);
    loopMesh.rotation.set(0.15, -side * 0.4, -side * 0.18);
    loopMesh.userData.bowLoop = side;
    bow.add(loopMesh);
    if (couture) {
      // Full second tier of French couture loops fanned gently wider & lower behind the primary silk loops.
      const outerLoop = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.01, -0.015), new THREE.Vector3(side * 0.13, 0.05, -0.02), new THREE.Vector3(side * 0.31, 0.07, -0.025),
        new THREE.Vector3(side * 0.42, -0.01, -0.02), new THREE.Vector3(side * 0.36, -0.10, -0.015), new THREE.Vector3(side * 0.18, -0.08, -0.01),
      ], true);
      const outerMesh = new THREE.Mesh(ribbonGeometry(outerLoop, 0.102, new THREE.Vector3(0, 0, 1)), satin);
      outerMesh.rotation.set(0.18, -side * 0.48, -side * 0.12);
      outerMesh.userData.bowLoop = side;
      bow.add(outerMesh);
    }
    const tail = new THREE.CatmullRomCurve3(long ? [
      new THREE.Vector3(0, -0.01, 0.015), new THREE.Vector3(side * 0.06, -0.16, 0.045), new THREE.Vector3(side * 0.13, -0.42, 0.06),
      new THREE.Vector3(side * (side > 0 ? 0.1 : 0.12), -0.72, 0.075), new THREE.Vector3(side * (side > 0 ? 0.2 : 0.17), -1.0, 0.085),
      new THREE.Vector3(side * (side > 0 ? 0.18 : 0.24), -1.22, 0.09),
    ] : [
      new THREE.Vector3(0, -0.01, 0.015), new THREE.Vector3(side * 0.05, -0.14, 0.04), new THREE.Vector3(side * 0.1, -0.29, 0.035), new THREE.Vector3(side * 0.16, -0.41, 0.05),
    ]);
    const tailMesh = new THREE.Mesh(ribbonGeometry(tail, couture ? 0.095 : 0.085, new THREE.Vector3(1, side * 0.3, 0).normalize(), long ? 96 : 40, true), satin);
    tailMesh.userData.bowTail = side;
    bow.add(tailMesh);
  }
  const knot = new THREE.Mesh(kit.geometry("knot", () => new THREE.SphereGeometry(0.065, 20, 14)), satin);
  knot.scale.set(couture ? 0.98 : 0.85, couture ? 0.9 : 0.8, couture ? 0.72 : 0.6);
  knot.userData.bowKnot = true;
  bow.add(knot);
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
  tie.userData.ribbonBow = true;
  tie.userData.twineTie = true;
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
/** Luxury Korean waterproof matte Ouya wrapping paper with subtle woven cotton fiber & hairline champagne-gold rim. */
function koreanGoldPaper(colorHex: string) {
  const dark = new THREE.Color(colorHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.32;
  const rnd = random(77);
  const map = paint(512, (g, s) => {
    g.fillStyle = colorHex;
    g.fillRect(0, 0, s, s);
    // Tactile matte florist paper grain & soft silk micro-fibers
    for (let i = 0; i < 3600; i++) {
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${dark ? 0.028 : 0.045})` : `rgba(0,0,0,${dark ? 0.06 : 0.025})`;
      g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 5, 1 + rnd() * 2);
    }
    // Delicate brushed champagne-gold double-hairline florist trim along the curved top rim (v = 1 -> canvas y = 0)
    // and upper side rims (fading cleanly above the gathered waist so it never clumps at the tie).
    const goldMain = dark ? "#e5c578" : "#d6b05c";
    const goldInner = dark ? "rgba(229,197,120,0.52)" : "rgba(202,163,82,0.48)";
    g.fillStyle = goldMain;
    g.fillRect(0, 0, s, 6);
    g.fillStyle = goldInner;
    g.fillRect(0, 11, s, 2);
    const sideGrad = g.createLinearGradient(0, 0, 0, s * 0.72);
    sideGrad.addColorStop(0, goldMain);
    sideGrad.addColorStop(0.75, goldMain);
    sideGrad.addColorStop(1, "rgba(214,176,92,0)");
    g.fillStyle = sideGrad;
    g.fillRect(0, 0, 6, s * 0.72);
    g.fillRect(s - 6, 0, 6, s * 0.72);
    const sideInner = g.createLinearGradient(0, 0, 0, s * 0.68);
    sideInner.addColorStop(0, goldInner);
    sideInner.addColorStop(0.75, goldInner);
    sideInner.addColorStop(1, "rgba(214,176,92,0)");
    g.fillStyle = sideInner;
    g.fillRect(11, 11, 2, s * 0.68);
    g.fillRect(s - 13, 11, 2, s * 0.68);
  });
  return new THREE.MeshPhysicalMaterial({
    map, roughness: 0.78, metalness: 0.04,
    sheen: dark ? 0.36 : 0.56, sheenColor: new THREE.Color(dark ? "#e8dcc4" : "#ffffff"), sheenRoughness: 0.55,
    vertexColors: true, side: THREE.DoubleSide,
  });
}

/** Luminous pearlescent ruffled inner Korean snow-tissue collar (hides bare green stems with soft silky folds). */
function pearlescentTissue(tintHex: string) {
  const rnd = random(93);
  const map = paint(256, (g, s) => {
    g.fillStyle = tintHex;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rnd() > 0.45 ? "rgba(255,255,255,0.09)" : "rgba(180,165,155,0.035)";
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 9, 1);
    }
    // Soft pearl highlight along the top ruffled rim
    const topGlow = g.createLinearGradient(0, 0, 0, 26);
    topGlow.addColorStop(0, "rgba(255,255,255,0.52)");
    topGlow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = topGlow;
    g.fillRect(0, 0, s, 26);
  });
  return new THREE.MeshPhysicalMaterial({
    map, roughness: 0.64, sheen: 0.92, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.38,
    vertexColors: true, side: THREE.DoubleSide,
  });
}

type ShapeLook = {
  center: number; size: number; gather: number; stemSpread: number;
  layers: { inner: boolean; organza?: boolean; open: number; r0: number; width: number; length: number; reflex: number; offset: number; count: number; rise: number; tip?: boolean; wave?: { amp: number; freq: number } }[];
  sleeve?: { bottom: number; bottomY: number; folds: number };
};
const shapeLooks: Record<"flared" | "diamond" | "cone" | "gathered" | "photo", ShapeLook> = {
  flared: {
    center: -0.86, size: 1, gather: 0.96, stemSpread: 0.16,
    layers: [
      { inner: true, open: 0.56, r0: 0.05, width: 1.3, length: 1.74, reflex: 0.05, offset: 0.45, count: 7, rise: 0.22, tip: true },
      { inner: false, open: 0.72, r0: 0.11, width: 1.6, length: 1.98, reflex: 0.12, offset: 0, count: 7, rise: 0.26, tip: true },
    ],
    sleeve: { bottom: 0.21, bottomY: -2.24, folds: 0.012 },
  },
  // Luxury 3-tier Korean couture photo-bouquet wrap: mirror-symmetric, softly scalloped billowing sheets (zero spiky
  // triangles!) with a ruffled pearlescent inner tissue collar that hugs the roses & conceals stems, a plush tonal
  // middle liner, and a gold-trimmed outer wrap cradling the photo fan cleanly in 360°.
  photo: {
    center: -0.72, size: 1.04, gather: 0.91, stemSpread: 0.14,
    layers: [
      { inner: true, organza: true, open: 0.54, r0: 0.08, width: 1.52, length: 1.84, reflex: 0.05, offset: Math.PI / 8, count: 8, rise: 0.20, wave: { amp: 0.042, freq: 11 } },
      { inner: true, open: 0.57, r0: 0.125, width: 1.94, length: 2.66, reflex: 0.08, offset: 0, count: 7, rise: 0.76, wave: { amp: 0.034, freq: 7 } },
      { inner: false, open: 0.60, r0: 0.17, width: 2.24, length: 2.98, reflex: 0.12, offset: Math.PI / 7, count: 7, rise: 0.84, wave: { amp: 0.040, freq: 6 } },
    ],
    sleeve: { bottom: 0.30, bottomY: -2.26, folds: 0.024 },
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
  const look = backRise >= 1.2
    ? shapeLooks.photo
    : shape && shape !== "slim" && shape !== "lying" ? shapeLooks[shape] : undefined;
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
      blooms.push(head);
      flowers.push({ dir: direction.clone(), radius: (kind === "tulip" ? 0.26 : 0.3) * headScaleVal });

      const girth = 0.02 * stemWeight(kind, form), spread = new THREE.Vector3(direction.x, 0, direction.z), joint = neckOf(kit, head, girth, 0.22);
      const [below, , inside] = joint.points;
      const foot = look ? look.stemSpread : 0.16; // (a cone's stems stay bunched, to come out of its tail together)
      const stemFoot = new THREE.Vector3(spread.x * foot, -2.15, spread.z * foot);
      const stemCurvePts = [inside, below, below.clone().lerp(tie, 0.5), tie.clone().addScaledVector(spread, 0.03), stemFoot];
      const stemMesh = stem(kit, stemCurvePts, girth * 0.85, girth * 1.1);
      // Group each flower head, receptacle, and stalk around its center of mass so Rapier3D physics can drop & collide
      // every single flower independently once the ribbon is untied (zero visual change while tied!).
      const com = stemFoot.clone().lerp(head.position, 0.56);
      const stemUnit = new THREE.Group();
      stemUnit.position.copy(com);
      head.position.sub(com);
      joint.receptacle.position.sub(com);
      stemMesh.position.sub(com);
      stemUnit.add(head, joint.receptacle, stemMesh);
      stemUnit.userData.bouquetStem = true;
      stemUnit.userData.stemIndex = i;
      stemUnit.userData.headObj = head;
      stemUnit.userData.headLocal = head.position.clone();
      stemUnit.userData.footLocal = stemFoot.clone().sub(com);
      stemUnit.userData.stemPoints = stemCurvePts.map(p => p.clone().sub(com));
      stemUnit.userData.stemGirth = girth;
      stemUnit.userData.bloomRadius = Math.max(0.11, (kind === "tulip" ? 0.22 : 0.27) * headScaleVal);
      stemUnit.userData.radialDir = new THREE.Vector3(direction.x, 0, direction.z);
      group.add(stemUnit);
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
    mesh.userData.bouquetLeaf = true;
    mesh.userData.leafAngle = az;
    group.add(mesh);
  }

  // What fills between the flowers. Baby's breath, as florists fill a round bouquet; or greenery only (asked for, or the
  // way tall single-kind bouquets are made: tulips, lilies, irises and spikes stand in their own leaves), or eucalyptus.
  const fill = spec.filler ?? (spec.flowers.every(f => f.kind === "tulip" || f.kind === "lily") ? "greenery" : undefined);
  let fillerGroup: THREE.Group;
  if (fill) fillerGroup = foliage(kit, center, tie, [...innerPockets, ...collarPockets], spec.kinds[0], fill === "eucalyptus", flowers, DOME_R, rnd);
  else {
    // Small-headed flowers (orchids, blossom branches, lilies, spikes) leave wide valleys between them: filled with baby's
    // breath like a rose bouquet, the filler outnumbers the flowers and the bouquet reads white. Those keep every other
    // inner cushion, and the collar that hides the stems.
    const smallHeads = spec.flowers.every(f => f.kind === "lily" || (f.form !== undefined && ["orchid", "phalaenopsis", "wisteria", "gypsophila", "twig", "blossom", "spike"].includes(f.form)));
    const filling = smallHeads ? innerPockets.filter((_, i) => i % 2 === 0) : innerPockets;
    fillerGroup = babysBreath(kit, center, tie, DOME_R, [...filling, ...collarPockets], flowers, rnd);
  }
  fillerGroup.userData.bouquetFiller = true;
  group.add(fillerGroup);

  // Two layers of tissue gathered at the tie, angled to hug the outer baby's breath collar snugly without exposing bare stems.
  // A named wrapping color dresses the outer layer, with a lighter tint of it inside. Unnamed, the inner tissue is a
  // whisper of the flowers' own color and the ribbon a deeper shade that goes with them.
  // Slim: the sheets stand closer to upright, narrower and taller, so the paper rises round the stems like a sleeve.
  // Lying: only the sheets behind and at the sides, the paper underneath it once it's laid down; the front is open.
  const layers = [
    { inner: true, open: 0.54, r0: 0.05, width: 1.22, length: 1.64, reflex: 0.06, offset: 0.25 },
    { inner: false, open: 0.66, r0: 0.125, width: 1.38, length: 1.78, reflex: 0.09, offset: 0 },
  ];
  // (Laid down, the paper stops a little shorter, so the flowers spill out past it.)
  const form = slim ? { open: 0.42, width: 0.8, length: lying ? 0.86 : 1.02 } : { open: 1, width: 1, length: 1 };
  const outerLook = look?.layers.find(l => !l.inner);
  const sheetSize: [number, number] = outerLook ? [outerLook.width * (0.55 + 0.45 * fullness), outerLook.length * (0.82 + 0.18 * fullness)]
    : [1.38 * (0.55 + 0.45 * gather) * form.width, 1.78 * (0.82 + 0.18 * gather) * form.length];
  const { inner: baseInner, outer: baseOuter, satin } = bouquetPapers(spec, kit, sheetSize);
  const isPhotoLook = look === shapeLooks.photo;
  const isFilm = spec.pattern === "frosted" || spec.pattern === "clear";
  // For solid-colored Korean photo bouquets, dress the outer billowing wrap in hairline gold-rimmed matte Ouya paper
  // and enable sculptural waist AO vertex shading across all sheets; preserve printed patterns & translucent films as requested.
  let inner = baseInner, outer = baseOuter, organzaMat = baseInner;
  if (isPhotoLook) {
    if (!spec.pattern) {
      const theme = themeColor(spec);
      const allWhite = !spec.wrap && !theme && spec.flowers.every((f, i) => colorFor(spec, f.kind, i, f) === "white");
      const outerHex = spec.wrap ? spec.wrap.hex : allWhite ? "#bccab0" : "#f5efe5";
      const darkOuter = new THREE.Color(outerHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.28;
      // Dark luxury wraps (black, obsidian, deep navy) line in rich velvet-charcoal + warm champagne ruffled tissue
      // rather than flat mid-grey; light/pastel wraps line in soft floral-tinted cotton matte + pearl tissue.
      const innerHex = spec.wrap
        ? (darkOuter ? mix(spec.wrap.hex, "#352e38", 0.42) : mix(spec.wrap.hex, "#ffffff", 0.34))
        : allWhite ? "#e4ead9" : theme ? mix(toneFor(theme, "true", "rose").body, "#ffffff", 0.78) : "#f6e8ec";
      const organzaHex = spec.wrap
        ? (darkOuter ? "#f6efe2" : mix(spec.wrap.hex, "#ffffff", 0.78))
        : "#fdf9f3";
      const baseMap = (baseInner as THREE.MeshPhysicalMaterial).map ?? null;
      if (!kit.owns(baseInner)) baseInner.dispose();
      outer = koreanGoldPaper(outerHex);
      inner = new THREE.MeshPhysicalMaterial({
        color: innerHex, map: baseMap,
        roughness: darkOuter ? 0.82 : 0.84, sheen: darkOuter ? 0.34 : 0.58, sheenColor: new THREE.Color(darkOuter ? "#d9cbb4" : "#ffffff"),
        vertexColors: true, side: THREE.DoubleSide,
      });
      organzaMat = pearlescentTissue(organzaHex);
    } else if (!isFilm) {
      organzaMat = pearlescentTissue("#fdf9f3");
    }
  }
  const sheets: THREE.Mesh[] = [];
  // A florist shape: every sheet of each ring laid on its ring's one cone, each over the last (as the laid-down bouquet's).
  if (look) for (const layer of look.layers) {
    const grow = 0.82 + 0.18 * fullness, longest = layer.length * grow * (1 + layer.rise * 0.5);
    const lay: WrapLayer = { r0: layer.r0, open: layer.open * grow, reflex: layer.reflex, ref: longest, inner: layer.inner, wave: layer.wave };
    const mat = layer.organza ? organzaMat : layer.inner ? inner : outer;
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + layer.offset, back = (1 - Math.cos(angle)) / 2;
      const sheet = paperSheet(lay, {
        angle, order: i, tip: layer.tip,
        width: layer.width * (0.55 + 0.45 * fullness), length: layer.length * grow * (1 + layer.rise * (back - 0.5)),
      });
      const mesh = new THREE.Mesh(sheet, mat);
      mesh.userData.wrapSheet = true;
      mesh.userData.wrapAngle = angle;
      mesh.userData.wrapInner = layer.inner;
      mesh.userData.wrapBack = Math.cos(angle) < 0.12;
      mesh.userData.wrapOrder = (layer.organza ? 0 : layer.inner ? 8 : 16) + i;
      mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); sheets.push(mesh);
    }
  }
  // Its sleeve over the stems: a florist shape's own, or asked for.
  const sleeveLook = look?.sleeve ?? (spec.sleeve && !lying ? { bottom: 0.2, bottomY: -2.22, folds: 0.01 } : undefined);
  if (sleeveLook) {
    // Use solid baseOuter on the stem sleeve so gold sheet-rim stripes don't appear horizontally on the skirt
    const mesh = new THREE.Mesh(stemSleeve({ top: 0.112, ...sleeveLook, tile: sheetSize }), isPhotoLook && !spec.pattern ? baseOuter : outer);
    mesh.userData.wrapSheet = true; mesh.userData.wrapSleeve = true; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); sheets.push(mesh);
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
      mesh.userData.wrapSheet = true;
      mesh.userData.wrapAngle = angle;
      mesh.userData.wrapInner = layer.inner;
      mesh.userData.wrapOrder = (layer.inner ? 0 : 7) + i;
      mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); sheets.push(mesh);
    }
  }

  const base = Math.min(tieOff(group, spec, kit, satin, isPhotoLook), sleeveLook ? sleeveLook.bottomY : 0);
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
    // Each place has a flattering, grounded eye-level / 3/4 view (never a steep bird's-eye look-down!).
    const pitch: Record<Surface, number> = { table: 0.48, marble: 0.42, bed: 0.48, window: 0.24, picnic: 0.34, beach: 0.22, bench: 0.22 };
    const view = spec.surface === "bench"
      ? { ...laid.view, above: 0.48, distance: 5.5, elevation: 1.0, radius: 2.35 }
      : laid.view;
    return spec.surface ? { ...laid, view, pedestal: false, surface: spec.surface, pitch: pitch[spec.surface] } : laid;
  }
  group.rotation.x = lean;
  // (In a pop-up book too: it stands on the paper floor.)
  if (studio || spec.surface || spec.popup) {
    // Standing on the floor on what reaches lowest (its sleeve, its stems, or its ribbon's tails), with room on the
    // floor round its foot for a frog or two, clear of WALL-E and EVE where they stand in front.
    group.updateMatrixWorld(true);
    const low = exactBoundsY(group).minY, stand = new THREE.Group();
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
function tieOff(group: THREE.Group, spec: FlowerSpec, kit: Kit, satin: THREE.Material, couture = false) {
  if (spec.tie === "twine") {
    const knot = twineTie(kit, kit.twineOf(spec.ribbon?.hex ?? JUTE), BAND);
    knot.position.y = TIE_Y + 0.01; group.add(knot);
    return -2.15;
  }
  const band = new THREE.Mesh(kit.geometry("ribbon:band", () => new THREE.CylinderGeometry(BAND.top, BAND.bottom, BAND.height, 64, 1, true)), satin);
  band.position.y = TIE_Y + 0.01;
  band.userData.ribbonBand = true;
  group.add(band);
  const long = spec.tie === "long";
  const bow = satinBow(kit, satin, long, couture);
  bow.position.set(0, TIE_Y + 0.01, BAND.top + 0.03); bow.scale.setScalar(couture ? 1.24 : 1.15);
  group.add(bow);
  return long ? Math.min(-2.15, TIE_Y + 0.01 - 1.22 * (couture ? 1.24 : 1.15) - 0.04) : -2.15;
}

/** Exact vertex-space vertical bounds (avoids inflated rotated AABB corners from Box3.setFromObject that make bouquets float). */
function exactBoundsY(root: THREE.Object3D): { minY: number; maxY: number } {
  let minY = Infinity, maxY = -Infinity;
  const v = new THREE.Vector3(), instMat = new THREE.Matrix4();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.attributes.position;
    if (!p) return;
    if (o instanceof THREE.InstancedMesh) {
      const step = Math.max(1, Math.floor(o.count / 120));
      for (let i = 0; i < o.count; i += step) {
        o.getMatrixAt(i, instMat);
        v.set(0, 0, 0).applyMatrix4(instMat).applyMatrix4(o.matrixWorld);
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      return;
    }
    const step = Math.max(1, Math.floor(p.count / 240));
    for (let i = 0; i < p.count; i += step) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
  });
  if (!Number.isFinite(minY)) {
    const b = new THREE.Box3().setFromObject(root);
    return { minY: b.min.y, maxY: b.max.y };
  }
  return { minY, maxY };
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
  const { minY, maxY } = exactBoundsY(group);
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
    spots.push(new THREE.Vector3(at.x, minY, at.y));
  }
  return {
    group, base: minY, floats: false, pedestal: !studio, pitch: 0.95, ...(studio ? { studio } : {}),
    view: { above: 0.3, distance: 4.6, elevation: 1.2, radius: 1.12 }, blooms, accent, spots,
    top: new THREE.Vector3(0, maxY, 0),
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

/** Procedural 512×512 tactile woven cotton/linen cloth albedo map for cotton/fabric vases. */
function cottonWeaveTexture() {
  const tex = paint(512, (g, s) => {
    const rnd = random(404);
    g.fillStyle = "#f2eee6";
    g.fillRect(0, 0, s, s);
    // Horizontal weft & vertical warp cotton threads with natural slub variation
    const step = 4;
    for (let y = 0; y < s; y += step) {
      const shade = 232 + Math.floor((rnd() - 0.5) * 18);
      g.fillStyle = `rgb(${shade}, ${shade - 3}, ${shade - 8})`;
      g.fillRect(0, y, s, 2.2);
      g.fillStyle = "rgba(95, 82, 65, 0.08)";
      g.fillRect(0, y + 2.2, s, 1.8);
    }
    for (let x = 0; x < s; x += step) {
      const shade = 236 + Math.floor((rnd() - 0.5) * 18);
      g.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 7}, 0.56)`;
      g.fillRect(x, 0, 2.2, s);
      // Plain-weave over/under stitch highlights
      for (let y = (x / step) % 2 === 0 ? 0 : step; y < s; y += step * 2) {
        g.fillStyle = "rgba(255, 252, 245, 0.34)";
        g.fillRect(x, y, 2, 2);
        g.fillStyle = "rgba(110, 96, 78, 0.14)";
        g.fillRect(x + 2, y + 2, 2, 2);
      }
    }
    // Organic linen slub flecks & soft subtle vertical fabric drape creases
    for (let i = 0; i < 650; i++) {
      const x = rnd() * s, y = rnd() * s, horiz = rnd() > 0.5;
      g.fillStyle = rnd() > 0.45 ? "rgba(138, 120, 98, 0.11)" : "rgba(255, 253, 248, 0.22)";
      g.fillRect(x, y, horiz ? 6 + rnd() * 14 : 1.5, horiz ? 1.5 : 6 + rnd() * 14);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 2.6);
  return tex;
}

/** Matching 512×512 woven cotton/linen bump heightmap so studio light catches every cross-weave fiber. */
function cottonWeaveRelief() {
  const tex = paint(512, (g, s) => {
    const rnd = random(405);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, s, s);
    const step = 4;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        const hi = Math.floor(178 + (rnd() - 0.5) * 26);
        const lo = Math.floor(86 + (rnd() - 0.5) * 22);
        g.fillStyle = `rgb(${hi},${hi},${hi})`;
        g.fillRect(alt ? x : x + 2, alt ? y : y + 2, 2, 2);
        g.fillStyle = `rgb(${lo},${lo},${lo})`;
        g.fillRect(alt ? x + 2 : x, alt ? y + 2 : y, 2, 2);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 2.6);
  return tex;
}

/** Hand-painted Van Gogh 1888 two-tone glazed ceramic earthenware texture (creamy bottom + warm ochre/tinted upper half). */
function ceramicTwoToneTexture(upperHex: string, lowerHex: string, seed: number) {
  const tex = paint(512, (g, s) => {
    const rnd = random(seed + 881);
    // Upper painted glaze half (y = 0..s*0.62 in canvas coordinates maps cleanly to the upper 52% of the visible ceramic belly!)
    const splitY = Math.round(s * 0.62);
    const upperGrad = g.createLinearGradient(0, 0, 0, splitY);
    upperGrad.addColorStop(0, mix(upperHex, "#fff4d4", 0.14));
    upperGrad.addColorStop(0.55, upperHex);
    upperGrad.addColorStop(1, mix(upperHex, "#7a4d16", 0.18));
    g.fillStyle = upperGrad;
    g.fillRect(0, 0, s, splitY + 14);

    // Lower pale porcelain / chalk-white earthenware half
    const lowerGrad = g.createLinearGradient(0, splitY, 0, s);
    lowerGrad.addColorStop(0, lowerHex);
    lowerGrad.addColorStop(0.65, mix(lowerHex, "#dce2ec", 0.28));
    lowerGrad.addColorStop(1, mix(lowerHex, "#b8c0d0", 0.42));
    g.fillStyle = lowerGrad;
    g.fillRect(0, splitY, s, s - splitY);

    // Expressive horizontal impasto pottery glaze brushstrokes across upper & lower halves
    for (let i = 0; i < 420; i++) {
      const y = rnd() * s;
      const inUpper = y < splitY + (Math.sin((i * 0.37)) * 6);
      const x = rnd() * s;
      const w = 22 + rnd() * 64;
      const h = 3 + rnd() * 8;
      if (inUpper) {
        const c = rnd() > 0.5 ? mix(upperHex, "#ffefc0", 0.24) : mix(upperHex, "#694112", 0.24);
        g.fillStyle = c;
        g.globalAlpha = 0.22 + rnd() * 0.22;
      } else {
        const c = rnd() > 0.55 ? "#ffffff" : mix(lowerHex, "#9aa6c0", 0.35);
        g.fillStyle = c;
        g.globalAlpha = 0.20 + rnd() * 0.22;
      }
      g.fillRect(x, y, w, h);
    }
    // Hand-painted horizontal ceramic glaze transition band (smooth painterly Arles earthenware seam!)
    g.globalAlpha = 0.78;
    for (let x = 0; x < s; x += 6) {
      const dy = Math.sin(x * 0.024) * 2.2 + Math.cos(x * 0.06) * 1.2;
      g.fillStyle = mix(upperHex, "#7a4a18", 0.28);
      g.fillRect(x, splitY + dy - 2.5, 8, 4);
    }
    g.globalAlpha = 1;
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Tactile wheel-thrown horizontal pottery rings + hand-brushed impasto ceramic relief map. */
function ceramicReliefTexture() {
  const tex = paint(256, (g, s) => {
    const rnd = random(882);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) {
      const v = 128 + Math.round(Math.sin(y * 0.55) * 20 + (rnd() - 0.5) * 18);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, s, 2.5);
    }
    for (let i = 0; i < 240; i++) {
      const v = rnd() > 0.5 ? 168 : 92;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(rnd() * s, rnd() * s, 14 + rnd() * 34, 2 + rnd() * 4);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

let sharedCottonMap: THREE.CanvasTexture | null = null;
let sharedCottonRelief: THREE.CanvasTexture | null = null;
let sharedCeramicRelief: THREE.CanvasTexture | null = null;

function vase(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const isVanGogh = spec.style === "vangogh";
  const vaseStyle = spec.vaseStyle ?? (isVanGogh ? "ceramic" : "glass");
  // One stem stands in a slim bud vase, as a single rose is given; a wide vase would swallow it.
  // In Van Gogh 1888 mode, plump 0.92× vase shows BOTH its golden-ochre upper shoulder & chalk-white base (or cotton bow!) cleanly!
  const n = spec.count, bud = n === 1, slim = bud ? 0.48 : 1;
  const vScale = isVanGogh && !bud ? 0.92 : 1;
  const vesselGroup = new THREE.Group();
  vesselGroup.scale.setScalar(vScale);
  group.add(vesselGroup);

  if (vaseStyle === "cotton") {
    // Tactile Woven Cotton / Linen Cloth Vase — organic plump fabric vessel with gathered neck collar & hand-tied cotton cord bow!
    if (!sharedCottonMap) { sharedCottonMap = cottonWeaveTexture(); sharedCottonMap.userData.shared = true; }
    if (!sharedCottonRelief) { sharedCottonRelief = cottonWeaveRelief(); sharedCottonRelief.userData.shared = true; }
    const clothProfile = [
      [0.02, 0], [0.35, 0], [0.49, 0.09], [0.58, 0.34], [0.59, 0.64],
      [0.49, 0.94], [0.35, 1.15], [0.33, 1.24], [0.39, 1.38], [0.37, 1.41], [0.32, 1.32],
    ];
    const clothGeo = new THREE.LatheGeometry(clothProfile.map(([x, y]) => new THREE.Vector2(x, y)), 72);
    // Subtle organic cloth drape pleats around the upper neck & gathered fabric lip!
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const r = Math.hypot(px, pz);
      if (r > 0.05 && py > 0.12) {
        const ang = Math.atan2(pz, px);
        const collar = THREE.MathUtils.smoothstep(py, 0.85, 1.36);
        const pleat = (Math.sin(ang * 9 + py * 2.2) * 0.015 + Math.cos(ang * 15 - 0.8) * 0.009) * (0.28 + 0.72 * collar);
        const nr = r + pleat;
        pos.setX(i, (px / r) * nr);
        pos.setZ(i, (pz / r) * nr);
      }
    }
    clothGeo.computeVertexNormals();
    const clothHex = spec.vaseColor ?? "#ebe1ce";
    const clothMat = new THREE.MeshPhysicalMaterial({
      color: clothHex,
      map: sharedCottonMap,
      bumpMap: sharedCottonRelief,
      bumpScale: isVanGogh ? 2.4 : 1.75,
      roughness: 0.93,
      metalness: 0,
      sheen: 0.85,
      sheenColor: new THREE.Color(mix(clothHex, "#ffffff", 0.55)),
      sheenRoughness: 0.58,
      side: THREE.DoubleSide,
    });
    const vessel = new THREE.Mesh(clothGeo, clothMat);
    vessel.scale.set(slim, 1, slim);
    vessel.castShadow = true;
    vessel.receiveShadow = true;
    vesselGroup.add(vessel);

    // Dark recessed interior well inside the mouth so looking from above shows natural depth
    const well = new THREE.Mesh(
      new THREE.CircleGeometry(0.32 * slim, 36).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#2b251e", roughness: 0.95 }),
    );
    well.position.y = 1.16;
    vesselGroup.add(well);

    // Hand-tied braided cotton twine wrap + delicate front bow cinched around the gathered cloth neck
    const cordColor = mix(clothHex, "#6e5840", 0.42);
    const cordMat = kit.twineOf(cordColor);
    const neckR = 0.345 * slim;
    for (let ring = 0; ring < 3; ring++) {
      const strand = new THREE.Mesh(new THREE.TorusGeometry(neckR + 0.007, 0.011, 10, 48), cordMat);
      strand.rotation.x = Math.PI / 2 + (ring - 1) * 0.03;
      strand.position.y = 1.19 + (ring - 1) * 0.022;
      strand.castShadow = true;
      vesselGroup.add(strand);
    }
    const knotGroup = new THREE.Group();
    knotGroup.position.set(0, 1.19, neckR + 0.018);
    const knotCore = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), cordMat);
    knotCore.scale.set(1.2, 0.9, 0.85);
    knotGroup.add(knotCore);
    for (const s of [-1, 1]) {
      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(s * 0.075, 0.048, 0.026),
        new THREE.Vector3(s * 0.115, 0.008, 0.016),
        new THREE.Vector3(s * 0.068, -0.026, 0.012),
        new THREE.Vector3(0, -0.004, 0),
      ]);
      const loop = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 20, 0.0095, 8, false), cordMat);
      loop.castShadow = true;
      knotGroup.add(loop);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.008, 0),
        new THREE.Vector3(s * 0.035, -0.085, 0.024),
        new THREE.Vector3(s * 0.062, -0.175, 0.034),
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.0085, 8, false), cordMat);
      tail.castShadow = true;
      knotGroup.add(tail);
    }
    vesselGroup.add(knotGroup);
  } else if (vaseStyle === "ceramic") {
    // Classic Van Gogh 1888 Two-Tone Glazed Ceramic / Earthenware Vase (plump round belly, cream lower + golden ochre/tinted upper!)
    if (!sharedCeramicRelief) { sharedCeramicRelief = ceramicReliefTexture(); sharedCeramicRelief.userData.shared = true; }
    const ceramicProfile = [
      [0.02, 0], [0.32, 0], [0.46, 0.12], [0.58, 0.44], [0.60, 0.72],
      [0.52, 0.98], [0.38, 1.18], [0.35, 1.28], [0.39, 1.36], [0.36, 1.38], [0.32, 1.30],
    ];
    const firstCol = colorFor(spec, spec.kinds[0], 0, spec.flowers[0]);
    const defaultUpper: Record<ColorName, string> = {
      yellow: "#dd9b2a", orange: "#cc7f36", red: "#c98538", pink: "#cf996b",
      lavender: "#b89658", blue: "#d49e38", white: "#9bb3a8",
    };
    const upperHex = spec.vaseColor ?? defaultUpper[firstCol] ?? "#dd9b2a";
    const lowerHex = isVanGogh ? "#eef0f5" : "#f2efe8";
    const glazeMap = ceramicTwoToneTexture(upperHex, lowerHex, spec.seed);
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: glazeMap,
      bumpMap: sharedCeramicRelief,
      bumpScale: isVanGogh ? 1.85 : 0.95,
      roughness: isVanGogh ? 0.68 : 0.36,
      metalness: 0,
      clearcoat: isVanGogh ? 0.08 : 0.44,
      clearcoatRoughness: isVanGogh ? 0.52 : 0.24,
      side: THREE.DoubleSide,
    });
    const vessel = new THREE.Mesh(
      new THREE.LatheGeometry(ceramicProfile.map(([x, y]) => new THREE.Vector2(x, y)), 72),
      ceramicMat,
    );
    vessel.scale.set(slim, 1, slim);
    vessel.castShadow = true;
    vessel.receiveShadow = !isVanGogh; // avoids jagged leaf shadow speckles on painted ceramic glaze while vase casts bold tabletop shadow!
    vesselGroup.add(vessel);

    const well = new THREE.Mesh(
      new THREE.CircleGeometry(0.33 * slim, 36).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#3b2c1a", roughness: 0.9 }),
    );
    well.position.y = 1.24;
    vesselGroup.add(well);
  } else {
    const profile = [[0.02, 0], [0.36, 0], [0.45, 0.06], [0.53, 0.32], [0.53, 0.62], [0.42, 0.95], [0.27, 1.2], [0.25, 1.32], [0.3, 1.45], [0.31, 1.47]];
    const glass = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 72), kit.glass);
    glass.scale.set(slim, 1, slim);
    vesselGroup.add(glass);
    const fill = profile.filter(([, y]) => y <= 0.82).map(([x, y]) => new THREE.Vector2(x * 0.94, y + 0.01));
    fill.push(new THREE.Vector2(0.48 * 0.94, 0.82), new THREE.Vector2(0, 0.82));
    const water = new THREE.Mesh(new THREE.LatheGeometry(fill, 72), kit.vaseWater);
    water.scale.set(slim, 1, slim);
    vesselGroup.add(water);
  }

  const opaqueVase = vaseStyle !== "glass";
  let accent: Tone | undefined;

  if (isVanGogh && !bud) {
    // Re-invented Van Gogh 1888 multi-variation impasto bouquet: 5 distinct 3D botanical variations of the requested flower
    // (shaggy double pompon, wild sweeping radiant bloom, drooping calyx-top waterfall bloom, luminous pale-hearted bloom,
    //  and deep viridian spiky calyx seed-bud) choreographed in dense overlapping 3D museum proportions!
    // Bold, visibly distinct Van Gogh stems plunging cleanly into the vase mouth (especially the iconic diagonal stem up-right!)
    const mouthY = 1.04 * vScale;
    const totalSlots = Math.min(Math.max(n, 13), VAN_GOGH_1888_SLOTS.length);
    for (let i = 0; i < totalSlots; i++) {
      const slot = VAN_GOGH_1888_SLOTS[i];
      const { kind, color } = vanGoghSlotFlower(spec, i);
      accent ??= toneFor(color, spec.shade, kind);
      const head = buildVanGoghBloom(kind, color, slot.variant, spec.seed + i * 53 + 17);
      if (kind === "rose" || kind === "peony" || kind === "tulip" || kind === "lotus") {
        head.userData.cuppedBloom = true;
      }
      const jx = (rnd() - 0.5) * 0.05, jy = (rnd() - 0.5) * 0.05, jz = (rnd() - 0.5) * 0.04;
      const hx = slot.x + jx, hy = slot.y + jy, hz = slot.z + jz;
      head.position.set(hx, hy, hz);
      const faceDir = new THREE.Vector3(...slot.dir).normalize();
      head.quaternion.setFromUnitVectors(UP, faceDir);
      head.rotateY((rnd() - 0.5) * 0.45);
      head.scale.setScalar(slot.scale * (0.95 + rnd() * 0.10));
      group.add(head);
      blooms.push(head);
      const neckPt = new THREE.Vector3(hx * 0.20, mouthY, hz * 0.20);
      const midPt = new THREE.Vector3(hx * 0.64, (hy + mouthY) * 0.52, hz * 0.56);
      const basePt = new THREE.Vector3(hx * 0.12, mouthY * 0.65, hz * 0.12);
      group.add(stem(kit, [new THREE.Vector3(hx, hy, hz), midPt, neckPt, basePt], 0.028, 0.036));
    }
    // 14 sweeping broad impasto viridian & olive leaves framing the lower-right, lower-left & vase collar!
    const leafSpots: [number, number, number, number, number, number][] = [
      [0.54, 1.38, 0.26, -1.04, 1.02, 0.92],
      [-0.56, 1.44, 0.24, -1.00, -0.96, 0.86],
      [0.68, 1.72, 0.14, -0.84, 1.24, 0.82],
      [-0.64, 1.80, 0.14, -0.88, -1.18, 0.80],
      [0.42, 1.90, 0.20, -0.74, 0.68, 0.72],
      [-0.44, 1.62, 0.22, -0.92, -0.62, 0.74],
      [0.74, 1.22, 0.16, -1.24, 1.46, 0.86],
      [-0.68, 1.26, 0.18, -1.20, -1.38, 0.82],
      [1.06, 2.08, 0.04, -0.76, 1.36, 0.72],
      [-0.78, 2.04, 0.06, -0.84, -1.30, 0.70],
      [0.26, 1.56, -0.26, -1.02, 2.55, 0.74],
      [-0.30, 1.62, -0.24, -0.96, -2.52, 0.74],
      [0.08, 1.98, -0.28, -0.80, 3.05, 0.70],
      [-0.14, 1.38, 0.26, -1.14, 0.16, 0.62],
    ];
    leafSpots.forEach(([lx, ly, lz, tiltX, yawY, len], i) => {
      const { kind, color } = vanGoghSlotFlower(spec, i);
      const leafMesh = buildVanGoghLeaf(color, kind, spec.seed + 700 + i * 29, len, len * 0.30);
      leafMesh.position.set(lx, ly, lz);
      leafMesh.rotation.set(tiltX, yawY, (rnd() - 0.5) * 0.22, "YXZ");
      group.add(leafMesh);
    });
    return {
      group, base: 0, floats: false, pedestal: false, ...(spec.surface ? { surface: spec.surface } : {}),
      view: { above: 1.48, distance: 9.8, elevation: 0.48, radius: 1.82 },
      blooms, accent: accent!,
      spots: [new THREE.Vector3(0.75, 0, 0.45), new THREE.Vector3(-0.8, 0, 0.35)], top: new THREE.Vector3(0, 3.32, 0.05),
    };
  }

  const size = bud ? 0.95 : Math.min(0.8, Math.max(0.5, 0.6 * Math.sqrt(7 / n)));
  const center = new THREE.Vector3(0, 1.3, 0);
  const neck = new THREE.Vector3(0, opaqueVase ? 1.26 : 1.32, 0);
  for (let i = 0; i < n; i++) {
    const tFrac = (i + 0.5) / n;
    const polar = bud ? 0.16 : (opaqueVase ? 1.18 : 1.1) * Math.sqrt(tFrac);
    const az = bud ? Math.PI / 2 : i * 2.39996 + rnd() * 0.3;
    const direction = onCap(polar, az);
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    const maxV = Math.max(1, headVariants[kind]);
    // Natural botanical variation inside every vase: mix hero fully-open blooms, mid-open blooms, and young buds!
    const stageIdx = bud && kind === "rose" && !form
      ? HERO_ROSE
      : maxV > 2
        ? (i % 5 === 0 ? Math.max(0, maxV - 3) : i % 3 === 0 ? Math.max(0, maxV - 2) : maxV - 1)
        : maxV - (rnd() < 0.35 ? 2 : 1);
    const head = flower(kit, kind, tone, Math.max(0, stageIdx), form);
    const stemReach = bud ? 0.78 : (0.72 + (i % 3) * 0.07 + rnd() * 0.05);
    head.position.copy(center).addScaledVector(direction, stemReach);
    head.quaternion.setFromUnitVectors(UP, direction);
    head.rotateY(rnd() * Math.PI * 2);
    head.scale.setScalar(size * headScale[kind] * (0.86 + (i % 3 === 0 ? 0.0 : 0.08) + rnd() * 0.16));
    group.add(head); blooms.push(head);
    const girth = 0.018 * stemWeight(kind, form), spread = new THREE.Vector3(direction.x, 0, direction.z), joint = neckOf(kit, head, girth, 0.2);
    const [below, , inside] = joint.points;
    group.add(joint.receptacle);
    group.add(stem(kit, [inside, below, below.clone().lerp(neck, 0.5).addScaledVector(spread, 0.08), neck.clone().addScaledVector(spread, 0.06), new THREE.Vector3(spread.x * 0.2, opaqueVase ? 0.95 : 0.06, spread.z * 0.2)], girth * 0.85, girth * 1.1));
  }
  const leaves = bud ? 2 : opaqueVase ? 8 : 6;
  for (let i = 0; i < leaves; i++) {
    const { kind } = pick(i);
    const mesh = new THREE.Mesh(leafFor(kit, kind), kit.green);
    const az = (i / leaves) * Math.PI * 2 + 0.35 + (rnd() - 0.5) * 0.18;
    const rad = opaqueVase ? 0.13 : 0.07;
    mesh.position.set(Math.sin(az) * rad, 1.30, Math.cos(az) * rad);
    mesh.rotation.set(-0.82, az + Math.PI, (rnd() - 0.5) * 0.16, "YXZ");
    mesh.scale.setScalar((kind === "tulip" || kind === "lily" ? 0.52 : 0.62) * (opaqueVase ? 1.06 : 1));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return {
    group, base: 0, floats: false, pedestal: !spec.surface && !isVanGogh, ...(spec.surface ? { surface: spec.surface } : {}),
    view: opaqueVase
      ? { above: 1.06, distance: 7.5, elevation: 0.88, radius: 1.12 }
      : { above: 1.3, distance: 7.6, elevation: 1.1, radius: 1.05 },
    blooms, accent: accent!,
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

/**
 * Sculpted 3D V-cambered lancet grass blade with curved outward-angled normals (Ghost of Tsushima / SimonDev technique):
 * - 3 vertices wide (left edge, raised central midrib, right edge) tapering along a graceful parabolic arch to a crisp apex.
 * - Curved normals (±34° sideways + upward lift) catch warm sunlight and specular wind-wave sheen from ANY camera angle!
 */
export function meadowBlade() {
  const segs = 4, H = 0.28, W = 0.044;
  const pos: number[] = [], norm: number[] = [], colors: number[] = [], idx: number[] = [];
  const rootC = new THREE.Color("#223e1b"), midC = new THREE.Color("#4d7c32"), tipC = new THREE.Color("#9ec662"), c = new THREE.Color();
  const n = new THREE.Vector3();

  for (let j = 0; j < segs; j++) {
    const h = j / segs;
    const halfW = W * 0.5 * Math.pow(1 - h, 0.72);
    const y = h * H;
    const leanZ = h * h * 0.052;
    const camber = 0.0075 * (1 - h * 0.75);
    c.copy(h < 0.48 ? rootC.clone().lerp(midC, h / 0.48) : midC.clone().lerp(tipC, (h - 0.48) / 0.52));
    // Left edge, raised center midrib, right edge
    for (const side of [-1, 0, 1]) {
      pos.push(side * halfW, y, leanZ + (side === 0 ? camber : 0));
      n.set(side * 0.56, 0.36 + h * 0.24, 0.74).normalize();
      norm.push(n.x, n.y, n.z);
      colors.push(c.r, c.g, c.b);
    }
  }
  // Sharp tapered apex tip
  const tipIdx = segs * 3;
  pos.push(0, H, 0.056);
  n.set(0, 0.62, 0.78).normalize();
  norm.push(n.x, n.y, n.z);
  colors.push(tipC.r, tipC.g, tipC.b);

  for (let j = 0; j < segs - 1; j++) {
    const r0 = j * 3, r1 = (j + 1) * 3;
    // Left half quad
    idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    // Right half quad
    idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
  }
  const topRow = (segs - 1) * 3;
  idx.push(topRow, topRow + 1, tipIdx, topRow + 1, topRow + 2, tipIdx);

  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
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

/**
 * Bespoke single dandelion scene rooted in a continuous lush emerald meadow (no floating dirt clod):
 *  - Calm sunset/sunrise/day (Photo 2): centered radiant 146-seed backlit blowball over lush tall foreground grass.
 *  - Wind-blown day/sunset (Photo 3): gently leaning right with half-blown crown + sweeping stream of seeds detaching off the head!
 *  - Night / moonlight (distinct nocturnal architecture): sculpted asymmetric mossy knoll, taller arching scape curving toward
 *    the moon & stars, companion bare/mini stems tucked at the base, low heroic angle, and an ascending silver-violet wish stream!
 */
function singleDandelion(spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed + 17);
  const { kind, tone, form } = picker(spec)(0);
  const night = spec.sky === "night";
  const snowy = spec.weather.includes("snow");
  const blowing = night || spec.effects.includes("seeds");

  // Seamless ground integration: openField already covers the rolling meadow (clear: 0) with 46,000 grass blades,
  // so avoid adding a circular ground disc or wide grass ring that creates an artificial circular seam!
  // Only tuck a delicate irregular tuft of short grass right around the root collar in non-snow meadows.
  const heightAt = (_x: number, _z: number) => 0;
  if (!snowy) {
    const blade = kit.geometry("meadow:blade", meadowBlade);
    const bladeCount = dense ? 140 : 80;
    const grass = new THREE.InstancedMesh(blade, kit.blade, bladeCount);
    grass.userData.noFrame = true;
    grass.userData.noAO = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
    const gTint = new THREE.Color();
    for (let i = 0; i < bladeCount; i++) {
      const a = rnd() * Math.PI * 2, frac = Math.pow(rnd(), 0.58), d = 0.06 + frac * 0.62;
      const x = (night ? 0.36 : 0) + Math.cos(a) * d, z = Math.sin(a) * d;
      at.set(x, -0.014, z);
      const leanWind = blowing ? -0.1 : 0;
      q.setFromEuler(e.set((rnd() - 0.5) * 0.34, rnd() * Math.PI * 2, leanWind + (rnd() - 0.5) * 0.32));
      const h = (0.48 + rnd() * 0.58) * (1 - 0.42 * frac);
      sc.set(0.76 + rnd() * 0.22, h, 0.76 + rnd() * 0.22);
      grass.setMatrixAt(i, m.compose(at, q, sc));
      const shade = 0.74 + rnd() * 0.26;
      grass.setColorAt(i, gTint.setRGB(shade * 0.94, shade, shade * 0.88));
    }
    group.add(grass);
  }

  // Hero dandelion stem & head placement — cinematic rule-of-thirds composition with low-angle backlit sky runway!
  const rootX = night ? 0.44 : blowing ? 0.36 : 0;
  const rootZ = night ? -0.06 : 0.02;
  const rootY = heightAt(rootX, rootZ);
  const headX = night ? 0.28 : blowing ? 0.24 : 0.01;
  const headY = rootY + (night ? 1.50 : blowing ? 1.46 : 1.40);
  const headZ = rootZ + (night ? 0.05 : 0.02);

  // Pivot stem + head together from the ground root so the entire dandelion bows naturally into each real wind gust!
  const stemPivot = new THREE.Group();
  stemPivot.position.set(rootX, rootY, rootZ);
  group.add(stemPivot);

  const dandMats = blowing ? kit.dandelion(tone) : null;
  const liveHead = blowing && dandMats
    ? makeLiveSheddingDandelionHead({
        coreMat: kit.part("dandelionCore"),
        greenMat: kit.green,
        raysMat: dandMats.rays,
        pappusMat: dandMats.pappus,
        direction: -1,
        seed: spec.seed + 613,
        sky: spec.sky,
      })
    : null;
  const head = liveHead ? liveHead.object : flower(kit, kind, tone, 0, form);
  const localHeadX = headX - rootX, localHeadY = headY - rootY, localHeadZ = headZ - rootZ;
  head.position.set(localHeadX, localHeadY, localHeadZ);
  const baseHeadRotZ = night ? 0.12 : blowing ? 0.09 : 0.03;
  head.rotation.set(night ? 0.10 : 0.08, night ? -0.15 : 0, baseHeadRotZ);
  head.scale.setScalar((night ? 1.08 : blowing ? 1.16 : 1.12) * headScale[kind]);
  stemPivot.add(head);
  head.updateMatrix();

  const girth = 0.028 * stemWeight(kind, form);
  const joint = neckOf(kit, head, girth, 0.22);
  stemPivot.add(joint.receptacle);
  const mid1 = night
    ? new THREE.Vector3(0.06, 0.48, -0.02)
    : blowing
      ? new THREE.Vector3(0.03, 0.46, 0.01)
      : new THREE.Vector3(-0.025, 0.46, -0.01);
  const mid2 = night
    ? new THREE.Vector3(-0.04, 1.00, 0.03)
    : blowing
      ? new THREE.Vector3(-0.05, 0.96, 0.02)
      : new THREE.Vector3(0.02, 0.94, 0.015);
  const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.02, 0), mid1, mid2, ...joint.points]);
  const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 44, girth * 1.18, girth * 0.72, 8), kit.stem);
  stemMesh.castShadow = true;
  stemPivot.add(stemMesh);

  // Shared fleshy root collar wrapping the base of the stem so every basal leaf petiole visibly joins the stem!
  const rootCrown = new THREE.Mesh(
    kit.geometry("dandelion:crown:single", () => new THREE.CylinderGeometry(0.034, 0.044, 0.06, 12).translate(0, 0.022, 0)),
    kit.stem,
  );
  rootCrown.position.set(rootX, rootY - 0.008, rootZ);
  group.add(rootCrown);

  // Lush 2-tier upright-arching basal rosette of true runcinate ("lion's tooth" / dent-de-lion) dandelion leaves
  // anchored directly into the stem's root collar at (rootX, rootY, rootZ)!
  const leaf = kit.geometry("leaf:dandelion", () => dandelionLeafGeometry());
  const rosette = [
    // Outer arching crown (6 broad jagged leaves springing directly from the stem collar)
    { yaw: -1.42, pitch: -0.96, scale: 1.16, yOff: 0.0 },
    { yaw: -0.52, pitch: -1.00, scale: 1.08, yOff: 0.0 },
    { yaw: 0.44, pitch: -0.98, scale: 1.12, yOff: 0.0 },
    { yaw: 1.48, pitch: -0.94, scale: 1.14, yOff: 0.0 },
    { yaw: 2.42, pitch: -0.98, scale: 1.06, yOff: 0.0 },
    { yaw: -2.44, pitch: -0.96, scale: 1.10, yOff: 0.0 },
    // Inner upright-cupped leaves hugging the stem base cleanly
    { yaw: -1.02, pitch: -0.54, scale: 0.96, yOff: 0.01 },
    { yaw: 0.14, pitch: -0.50, scale: 0.92, yOff: 0.01 },
    { yaw: 1.08, pitch: -0.56, scale: 0.95, yOff: 0.01 },
    { yaw: 2.86, pitch: -0.52, scale: 0.90, yOff: 0.01 },
  ];
  for (const r of rosette) {
    const mesh = new THREE.Mesh(leaf, kit.green);
    mesh.position.set(rootX + Math.sin(r.yaw) * 0.014, rootY + r.yOff, rootZ + Math.cos(r.yaw) * 0.014);
    mesh.rotation.set(r.pitch, r.yaw, 0, "YXZ");
    mesh.scale.setScalar(r.scale);
    mesh.castShadow = true;
    group.add(mesh);
  }

  // Mark live shedding head so `gift-world.ts` does NOT spawn conflicting random grass-level seeds!
  if (blowing) {
    group.userData.liveSheddingDandelion = true;
  }

  return {
    group, base: 0, floats: false, pedestal: false,
    // Cinematic macro framing: intimate distance + gentle upward low-angle gaze (-3.2 deg) + rule-of-thirds sky runway!
    view: night
      ? { above: 1.24, distance: 3.38, elevation: 0.04, radius: 0.92 }
      : blowing
        ? { above: 1.20, distance: 3.12, elevation: 0.04, radius: 0.86 }
        : { above: 1.10, distance: 3.45, elevation: 0.08, radius: 0.92 },
    pitch: blowing ? -0.055 : -0.02,
    ...(blowing ? { frame: { top: headY + 0.54, minX: -0.92, maxX: 0.68, front: 0.32 } } : {}),
    blooms: [head],
    accent: tone,
    spots: [new THREE.Vector3(-0.75, heightAt(-0.75, 0.65), 0.65)],
    top: new THREE.Vector3(headX, headY + 0.36, headZ),
    stage: new THREE.Vector3(-0.65, heightAt(-0.65, 0.72), 0.72),
    animate(t) {
      kit.wind.value = t;
      const gust = liveHead ? liveHead.gustAt(t) : 0.25;
      // Stem & head bow together into the incoming wind gust (leftward = +Z rotation), then rebound smoothly in the lull!
      stemPivot.rotation.z = blowing ? (0.025 + gust * 0.075 + Math.sin(t * 1.45) * (0.012 + 0.016 * gust)) : Math.sin(t * 1.15) * 0.022;
      head.rotation.z = baseHeadRotZ + (blowing ? gust * 0.045 + Math.sin(t * 1.9 + 0.4) * 0.018 : Math.sin(t * 1.25) * 0.025);
      liveHead?.update(t);
    },
  };
}

/**
 * Authentic wild dandelion clump / group ("a group of dandelions", "a clump of dandelions"):
 * one lush upright-arching basal rosette of deeply lobed dent-de-lion leaves crowned by staggered
 * snowy-white fluffy blowballs (one actively shedding seeds in the breeze), golden-yellow dandelion
 * blooms, and closed upright green buds rising organically together from the same root crown!
 */
function dandelionClump(spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed + 71);
  const { kind, tone, form } = picker(spec)(0);
  const night = spec.sky === "night";
  const snowy = spec.weather.includes("snow");
  const blowing = night || spec.effects.includes("seeds");
  const whiteOnly = spec.colors.length === 1 && spec.colors[0] === "white";

  // Seamless ground integration: openField already covers the entire rolling meadow (clear: 0) with 46,000 grass blades,
  // so we NEVER add a circular ground disc or wide R=2.3 grass ring that creates an artificial circular seam!
  // Only tuck a delicate, natural irregular tuft of short blades right around the root crown in non-snow meadows.
  if (!snowy) {
    const blade = kit.geometry("meadow:blade", meadowBlade);
    const bladeCount = dense ? 140 : 80;
    const grass = new THREE.InstancedMesh(blade, kit.blade, bladeCount);
    grass.userData.noFrame = true;
    grass.userData.noAO = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
    const gTint = new THREE.Color();
    for (let i = 0; i < bladeCount; i++) {
      const a = rnd() * Math.PI * 2, frac = Math.pow(rnd(), 0.55), d = 0.08 + frac * 0.68;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      at.set(x, -0.014, z);
      q.setFromEuler(e.set((rnd() - 0.5) * 0.36, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.34));
      const h = (0.48 + rnd() * 0.58) * (1 - 0.42 * frac);
      sc.set(0.76 + rnd() * 0.22, h, 0.76 + rnd() * 0.22);
      grass.setMatrixAt(i, m.compose(at, q, sc));
      const shade = 0.72 + rnd() * 0.26;
      grass.setColorAt(i, gTint.setRGB(shade * 0.94, shade, shade * 0.88));
    }
    group.add(grass);
  }

  // 1. Unified central fleshy root crown at (0, 0, 0): EVERY single dandelion stem, yellow bloom stem,
  //    bud stalk, and jagged dent-de-lion leaf petiole physically originates from this ONE shared plant crown!
  const crownHub = new THREE.Mesh(
    kit.geometry("dandelion:crown:clump", () => new THREE.CylinderGeometry(0.056, 0.072, 0.085, 14).translate(0, 0.032, 0)),
    kit.stem,
  );
  crownHub.position.set(0, -0.012, 0);
  crownHub.castShadow = true;
  group.add(crownHub);

  // 14-leaf upright-arching basal rosette of deeply lobed runcinate "lion's tooth" dandelion leaves
  // emerging cleanly around the outer perimeter of the shared central root crown (zero detached leaves, zero stem piercing!)
  const leafGeo = kit.geometry("leaf:dandelion", () => dandelionLeafGeometry(0.72, 0.24));
  for (let i = 0; i < 14; i++) {
    const inner = i >= 8;
    const ringIdx = inner ? i - 8 : i;
    const ringCount = inner ? 6 : 8;
    const yaw = (ringIdx / ringCount) * Math.PI * 2 + (inner ? 0.36 : 0.06) + (rnd() - 0.5) * 0.18;
    // Outer ring arches gracefully outward around the plant crown; inner ring cups upward cleanly around the rising stems
    const pitch = inner ? (-0.64 - rnd() * 0.12) : (-0.98 - rnd() * 0.14);
    const lMesh = new THREE.Mesh(leafGeo, kit.green);
    const rOff = inner ? 0.034 : 0.044;
    lMesh.position.set(Math.sin(yaw) * rOff, inner ? 0.008 : 0.0, Math.cos(yaw) * rOff);
    lMesh.rotation.set(pitch, yaw, (rnd() - 0.5) * 0.10, "YXZ");
    lMesh.scale.setScalar((inner ? 0.94 : 1.15) + (rnd() - 0.5) * 0.12);
    lMesh.castShadow = true;
    group.add(lMesh);
  }

  const girth = 0.025 * stemWeight(kind, form);
  const blooms: THREE.Object3D[] = [];
  const swayingStems: { pivot: THREE.Group; ph: number; amp: number }[] = [];
  let liveHead: ReturnType<typeof makeLiveSheddingDandelionHead> | null = null;

  // 2. Staggered snowy-white dandelion puffballs rising TOGETHER from the EXACT central root crown (r <= 0.026)!
  //    Each stem rises steeply out of the inner crown first (clearing every outward-arching leaf!), then gracefully fans outward!
  const puffSpecs = [
    { rx: 0.0, rz: -0.012, hx: -0.02, hy: 1.54, hz: -0.05, sc: 1.08, live: blowing },
    { rx: -0.024, rz: 0.008, hx: -0.52, hy: 1.22, hz: 0.08, sc: 0.96, live: false },
    { rx: 0.024, rz: -0.010, hx: 0.46, hy: 1.28, hz: -0.10, sc: 0.92, live: false },
    ...(whiteOnly ? [{ rx: 0.026, rz: 0.018, hx: 0.62, hy: 0.98, hz: 0.16, sc: 0.84, live: false }] : []),
  ];
  const dandMats = blowing ? kit.dandelion(tone) : null;
  for (let i = 0; i < puffSpecs.length; i++) {
    const ps = puffSpecs[i];
    const pivot = new THREE.Group();
    pivot.position.set(ps.rx, 0, ps.rz);
    group.add(pivot);

    let head: THREE.Object3D;
    if (ps.live && dandMats) {
      liveHead = makeLiveSheddingDandelionHead({
        coreMat: kit.part("dandelionCore"),
        greenMat: kit.green,
        raysMat: dandMats.rays,
        pappusMat: dandMats.pappus,
        direction: -1,
        seed: spec.seed + 613,
        sky: spec.sky,
      });
      head = liveHead.object;
    } else {
      head = flower(kit, kind, tone, i % 2 === 0 ? 0 : 2, form);
    }
    const lx = ps.hx - ps.rx, ly = ps.hy, lz = ps.hz - ps.rz;
    head.position.set(lx, ly, lz);
    head.rotation.set(0.08 + (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.6, -lx * 0.24);
    head.scale.setScalar(ps.sc * headScale[kind]);
    pivot.add(head);
    head.updateMatrix();
    blooms.push(head);

    const joint = neckOf(kit, head, girth, 0.20);
    pivot.add(joint.receptacle);
    // Fountain-curve emergence: rise steeply inside the central rosette first, then sweep gracefully outward!
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.015, 0),
      new THREE.Vector3(lx * 0.16, ly * 0.30, lz * 0.18),
      new THREE.Vector3(lx * 0.62, ly * 0.68, lz * 0.64),
      ...joint.points,
    ]);
    const stemMesh = new THREE.Mesh(taperedTube(curve, 28, girth * 1.12, girth * 0.70, 7), kit.stem);
    stemMesh.castShadow = true;
    pivot.add(stemMesh);
    swayingStems.push({ pivot, ph: i * 1.7 + rnd(), amp: ps.live ? 0.045 : 0.032 });
  }

  // 3. Golden-yellow blooming dandelion flowers emerging from the EXACT SAME central root crown (r <= 0.030)!
  if (!whiteOnly) {
    const yellowGeo = kit.geometry("dandelion:yellow:florets", () => yellowDandelionHead(211).florets);
    const yellowBractGeo = kit.geometry("dandelion:yellow:bracts", () => yellowDandelionHead(211).bracts);
    const yellowMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.52, side: THREE.DoubleSide, emissive: new THREE.Color("#ffb800"), emissiveIntensity: night ? 0.28 : 0.10 });
    const yellowSpecs = [
      { rx: 0.016, rz: 0.018, hx: 0.26, hy: 0.96, hz: 0.26, sc: 1.04, tiltX: 0.34, tiltZ: -0.22 },
      { rx: -0.028, rz: 0.014, hx: -0.74, hy: 0.80, hz: 0.26, sc: 0.96, tiltX: 0.36, tiltZ: 0.44 },
      { rx: 0.028, rz: 0.006, hx: 0.74, hy: 0.86, hz: 0.10, sc: 0.92, tiltX: 0.26, tiltZ: -0.40 },
      { rx: -0.018, rz: 0.024, hx: -0.42, hy: 0.86, hz: 0.34, sc: 0.82, tiltX: 0.30, tiltZ: 0.28 },
    ];
    for (let i = 0; i < yellowSpecs.length; i++) {
      const ys = yellowSpecs[i];
      const pivot = new THREE.Group();
      pivot.position.set(ys.rx, 0, ys.rz);
      group.add(pivot);

      const bloomGrp = new THREE.Group();
      const bMesh = new THREE.Mesh(yellowBractGeo, kit.green);
      const fMesh = new THREE.Mesh(yellowGeo, yellowMat);
      bMesh.castShadow = fMesh.castShadow = true;
      bloomGrp.add(bMesh, fMesh);
      const lx = ys.hx - ys.rx, ly = ys.hy, lz = ys.hz - ys.rz;
      bloomGrp.position.set(lx, ly, lz);
      bloomGrp.rotation.set(ys.tiltX, rnd() * Math.PI * 2, ys.tiltZ);
      bloomGrp.scale.setScalar(ys.sc);
      pivot.add(bloomGrp);
      blooms.push(bloomGrp);

      // Rises cleanly out of the central crown before curving gracefully outward above the jagged leaves!
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.015, 0),
        new THREE.Vector3(lx * 0.22, ly * 0.36, lz * 0.24),
        new THREE.Vector3(lx * 0.66, ly * 0.72, lz * 0.68),
        new THREE.Vector3(lx, ly + 0.02, lz),
      ]);
      const stemMesh = new THREE.Mesh(taperedTube(curve, 22, girth * 0.95, girth * 0.62, 6), kit.stem);
      stemMesh.castShadow = true;
      pivot.add(stemMesh);
      swayingStems.push({ pivot, ph: i * 2.1 + 0.6, amp: 0.026 });
    }
  }

  // 4. Slender teardrop green dandelion buds rising from the EXACT SAME central root crown cleanly above the leaves!
  const budBractGeo = kit.geometry("dandelion:bud:bracts", () => dandelionBudGeometry(317).bracts);
  const budTipGeo = kit.geometry("dandelion:bud:tip", () => dandelionBudGeometry(317).tip);
  const budTipMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.58, side: THREE.DoubleSide });
  const budSpecs = [
    { rx: -0.022, rz: 0.020, hx: -0.34, hy: 0.56, hz: 0.28 },
    { rx: 0.022, rz: 0.018, hx: 0.36, hy: 0.58, hz: 0.24 },
    { rx: 0.014, rz: -0.018, hx: 0.22, hy: 0.68, hz: -0.14 },
  ];
  for (const bs of budSpecs) {
    const budGrp = new THREE.Group();
    budGrp.add(new THREE.Mesh(budBractGeo, kit.green), new THREE.Mesh(budTipGeo, budTipMat));
    budGrp.position.set(bs.hx, bs.hy, bs.hz);
    const dx = bs.hx - bs.rx, dz = bs.hz - bs.rz;
    budGrp.rotation.set(dz * 0.55, rnd() * Math.PI * 2, -dx * 0.55);
    group.add(budGrp);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bs.rx, -0.012, bs.rz),
      new THREE.Vector3(bs.rx + dx * 0.24, bs.hy * 0.48, bs.rz + dz * 0.24),
      new THREE.Vector3(bs.rx + dx * 0.72, bs.hy * 0.82, bs.rz + dz * 0.72),
      new THREE.Vector3(bs.hx, bs.hy + 0.008, bs.hz),
    ]);
    const budStem = new THREE.Mesh(taperedTube(curve, 14, girth * 0.72, girth * 0.50, 5), kit.stem);
    budStem.castShadow = true;
    group.add(budStem);
  }

  if (blowing) group.userData.liveSheddingDandelion = true;

  return {
    group, base: 0, floats: false, pedestal: false,
    // Intimate low-angle macro botanical framing: emphasizes the dandelion cluster as the clear hero (~55-65% frame height)
    // while keeping the sweeping aurora borealis, moon, and distant horizon beautifully framed above!
    view: { above: 1.02, distance: 3.55, elevation: 0.05, radius: 1.05 },
    pitch: -0.052,
    frame: { top: 2.12, minX: -0.94, maxX: 0.92, front: 0.42 },
    blooms,
    accent: tone,
    spots: [new THREE.Vector3(-0.85, 0, 0.75)],
    top: new THREE.Vector3(0, 1.65, 0),
    animate: (t) => {
      kit.wind.value = t;
      liveHead?.update(t);
      for (const s of swayingStems) {
        s.pivot.rotation.z = Math.sin(t * 1.15 + s.ph) * s.amp;
        s.pivot.rotation.x = Math.cos(t * 0.85 + s.ph) * s.amp * 0.65;
      }
    },
    ...(night ? { glow: { strength: 0.44, radius: 0.52, threshold: 0.96 } } : {}),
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
  const isDandelion = form === "dandelion";
  const blowingDandelion = isDandelion && (spec.effects.includes("seeds") || spec.sky === "night");
  const head = flower(kit, kind, tone, isDandelion ? (blowingDandelion ? 1 : 0) : hero ? HERO_ROSE : headVariants[kind] - 1, form);
  head.position.set(0, 0.32, 0.02);
  head.rotation.x = sunflower ? 1.15 : isDandelion ? 0.16 : hero ? 0.5 : 0.32;
  if (blowingDandelion) head.rotation.z = 0.16;
  head.scale.setScalar(1.05 * headScale[kind]);
  if (blowingDandelion) {
    group.userData.dandelionStream = {
      origin: new THREE.Vector3(head.position.x - 0.06, head.position.y + 0.1, head.position.z + 0.04),
      direction: -1 as const,
    };
  }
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
  const { leaf } = isDandelion ? { leaf: kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) } : stemLeaf(kit, kind), toothed = !isDandelion && (kind === "daisy" || kind === "peony"), nodePos = new THREE.Vector3();
  // Leaves alternate left and right (yaw ±π/2 points a leaf along ∓x), each turned a little toward or away from the
  // viewer, and grow from the stem's surface so none passes through it. Dandelions grow a jagged basal rosette near the base.
  const nodes = isDandelion
    ? [{ t: 0.06, yaw: -1.45, scale: 1.05 }, { t: 0.08, yaw: 1.65, scale: 0.98 }, { t: 0.1, yaw: -0.25, scale: 0.92 }, { t: 0.07, yaw: 2.85, scale: 0.9 }]
    : sunflower
    ? [{ t: 0.36, yaw: -1.45, scale: 1.05 }, { t: 0.54, yaw: 1.7, scale: 0.95 }, { t: 0.72, yaw: -1.2, scale: 0.82 }, { t: 0.86, yaw: 1.4, scale: 0.62 }]
    : strap
      ? [{ t: 0.28, yaw: 1.35, scale: 0.85 }, { t: 0.48, yaw: -1.35, scale: 0.78 }]
      : [{ t: 0.3, yaw: -1.35, scale: 0.95 }, { t: 0.5, yaw: 1.75, scale: 0.85 }, { t: 0.7, yaw: -1.8, scale: 0.7 }];
  for (const { t, yaw, scale } of nodes) {
    stemCurve.getPointAt(t, nodePos);
    const mesh = new THREE.Mesh(leaf, kit.green);
    mesh.position.copy(nodePos).add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.02));
    const pitch = isDandelion ? 1.18 : strap ? 0.42 : sunflower ? 0.78 : 0.95;
    mesh.rotation.set(-pitch, yaw, 0, "YXZ");
    mesh.scale.setScalar(scale * (toothed ? 1.5 : 1) * (isDandelion ? 1.1 : leafing)); // the toothed leaf is drawn smaller than the others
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

function meadow(spec: FlowerSpec, kit: Kit, dense: boolean, avoidPath?: (x: number, z: number) => boolean): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec), blooms: THREE.Object3D[] = [];
  const R = 1.75, heightAt = (_x: number, _z: number) => 0;
  const onBeachSand = spec.surface === "beach";
  const onSnowField = spec.weather.includes("snow");
  // Recessed fallback floor disc (skipped on Swash ocean beach & winter snowfields so blooms grow directly out of sand or snow!)
  if (!onBeachSand && !onSnowField) {
    const ground = new THREE.Mesh(kit.geometry("meadow:flatground", () => new THREE.CircleGeometry(R, 48, 0, Math.PI * 2).rotateX(-Math.PI / 2)), kit.ground);
    ground.position.y = -0.045;
    ground.receiveShadow = true;
    ground.userData.noFrame = true;
    group.add(ground);
  }

  // Softly feathered foreground hero grass nestled around the stems (skipped on coastal beach sand & snowfields!)
  const allDandelions = spec.flowers.length > 0 && spec.flowers.every(f => f.form === "dandelion");
  if (!onBeachSand && !onSnowField) {
    const blade = kit.geometry("meadow:blade", meadowBlade);
    const bladeCount = allDandelions ? (dense ? 900 : 450) : (dense ? 460 : 240);
    const grass = new THREE.InstancedMesh(blade, kit.blade, bladeCount);
    grass.userData.noFrame = true;
    grass.userData.noAO = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
    const gTint = new THREE.Color();
    let grassPlaced = 0;
    for (let i = 0; i < bladeCount; i++) {
      const a = rnd() * Math.PI * 2, frac = Math.pow(rnd(), 0.72), d = frac * (allDandelions ? 1.55 : 0.92);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (avoidPath?.(x, z)) continue;
      at.set(x, -0.012, z);
      q.setFromEuler(e.set((rnd() - 0.5) * 0.34, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.34));
      const h = (0.62 + rnd() * 0.76) * (1 - 0.25 * frac);
      sc.set(0.8 + rnd() * 0.24, h, 0.8 + rnd() * 0.24);
      grass.setMatrixAt(grassPlaced, m.compose(at, q, sc));
      const shade = 0.78 + rnd() * 0.34;
      grass.setColorAt(grassPlaced++, gTint.setRGB(shade * 0.96, shade, shade * 0.9));
    }
    grass.count = grassPlaced;
    group.add(grass);
  }

  const swaying: { object: THREE.Object3D; phase: number }[] = [];
  const nodePos = new THREE.Vector3();
  let accent: Tone | undefined, top = new THREE.Vector3(0, 1, 0);

  // SPECIAL MODE A: Two flowers of ANY kind (roses, tulips, sunflowers, lilies, peonies, orchids, lavender spikes,
  // cherry blossoms, dandelions, or mixed pairs) on a glass-smooth parametric HEART (♡) curve, with full hero-sized
  // blooms aligned along the curving stem tips, true vertex-exact intimate spacing, and perfectly mirrored outer leaves!
  if (spec.heartStems) {
    const heartGroup = new THREE.Group();
    group.add(heartGroup);

    const upVec = new THREE.Vector3(0, 1, 0);
    const DESIRED_GAP = 0.045; // intimate romantic breathing sliver between the two full-sized blooms' nearest petals
    const heightY = 1.48;

    // C-infinity smooth parametric heart curve (u in [0, PI]: PI = bottom root, ~0.82 = rounded lobe peak, 0.54..0.76 = upper cleft)
    const heartUnit = (u: number) => {
      const su = Math.sin(u);
      const hx = 0.38 * su + 0.62 * su * su * su;
      const hy = (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u) + 17) / 28.95;
      return { hx, hy };
    };

    // Exact innermost petal vertex reach of an oriented flower head (avoids Box3 corner over-estimation!)
    const vertTmp = new THREE.Vector3();
    const exactInnerReach = (obj: THREE.Object3D, side: number) => {
      obj.updateMatrixWorld(true);
      let reach = -Infinity;
      obj.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const pos = (mesh.geometry as THREE.BufferGeometry).attributes.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 900));
        for (let i = 0; i < pos.count; i += step) {
          vertTmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          const r = side < 0 ? vertTmp.x : -vertTmp.x;
          if (r > reach) reach = r;
        }
      });
      return Number.isFinite(reach) ? reach : 0.24;
    };

    // 1. Pre-build & scale both blooms to lush hero size (normalizing only extreme species so every kind looks balanced).
    const prepared = [0, 1].map(sideIdx => {
      const s = sideIdx === 0 ? -1 : 1;
      const { kind, tone, form } = pick(sideIdx);
      accent ??= tone;
      const isSpike = form === "spike";
      const isBranch = form === "blossom" || form === "twig";
      const isSunflower = kind === "sunflower";
      const isDandelion = form === "dandelion";
      const isStrap = kind === "tulip" || kind === "lily" || kind === "lotus";

      const head = flower(kit, kind, tone, 0, form);
      const baseScale = (isSpike ? 0.65 : isBranch ? 0.65 : isSunflower ? 0.9 : isDandelion ? 0.96 : 1.06) * headScale[kind];
      head.scale.setScalar(baseScale);

      const box = boundsOf(head);
      const rawSpan = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      const rawHeight = box.max.y - box.min.y;
      let fit = 1;
      if (rawSpan > 0.64) fit = Math.min(fit, 0.64 / rawSpan);
      const maxH = isSpike || isBranch ? 0.5 : 0.52;
      if (rawHeight > maxH) fit = Math.min(fit, maxH / rawHeight);
      if (fit !== 1) head.scale.multiplyScalar(fit);

      // Solve smooth parametric cleft endpoint (uTip, archX) for exact intimate gap along the true stem tangent!
      let best = { uTip: 0.58, archX: 0.98, err: Infinity };
      for (let uTip = 0.44; uTip <= 0.78; uTip += 0.02) {
        const hTip = heartUnit(uTip);
        const hPrev = heartUnit(uTip + 0.02);
        const estTan = new THREE.Vector3(-s * (hPrev.hx - hTip.hx) * 0.98, (hTip.hy - hPrev.hy) * heightY, 0.001).normalize();
        const estDir = estTan.clone();
        estDir.z += isSunflower ? 0.46 : 0.24;
        estDir.normalize();
        head.position.set(0, 0, 0);
        head.quaternion.setFromUnitVectors(upVec, estDir);
        const reach = exactInnerReach(head, s);
        const neededTipX = reach + DESIRED_GAP * 0.5;
        const archX = THREE.MathUtils.clamp(neededTipX / hTip.hx, 0.88, 1.1);
        const err = Math.abs(archX * hTip.hx - neededTipX) + Math.abs(uTip - 0.56) * 0.07;
        if (err < best.err) best = { uTip, archX, err };
      }

      return { sideIdx, s, kind, tone, form, head, isDandelion, isSunflower, isStrap, uTip: best.uTip, archX: best.archX };
    });

    // Use symmetric parametric heart parameters matching the wider/longer of the two blooms (supports mixed pairs cleanly!)
    const uTip = Math.max(prepared[0].uTip, prepared[1].uTip);
    const archX = Math.max(prepared[0].archX, prepared[1].archX);

    const tipTangent = new THREE.Vector3();
    const bloomDir = new THREE.Vector3();
    const leafTangent = new THREE.Vector3();
    const curveOut = new THREE.Vector3();
    const leafDir = new THREE.Vector3();
    const sunFace = new THREE.Vector3();
    const leafX = new THREE.Vector3();
    const leafZ = new THREE.Vector3();
    const leafBasis = new THREE.Matrix4();
    const petioleMid = new THREE.Vector3();
    const thornGeo = kit.geometry("thorn:rose", thornGeometry);
    const petioleGeo = kit.geometry("petiole:unit", () => {
      const g = new THREE.CylinderGeometry(0.68, 1.0, 1, 7);
      g.translate(0, 0.5, 0);
      return g;
    });

    for (const item of prepared) {
      const { sideIdx, s, kind, form, head, isDandelion, isSunflower, isStrap } = item;
      const plant = new THREE.Group();
      const isWoody = form === "blossom" || form === "twig";
      const girth = 0.026 * stemWeight(kind, form);

      // Leaf attachment parameters along the lower-to-mid sweeping outer curve (dandelions grow basal leaf rosettes low in the grass)
      const leafSpecs: readonly [number, number][] = isDandelion
        ? [[0.03, 0.74], [0.08, 0.68]]
        : isStrap
          ? [[0.11, 0.7], [0.25, 0.64], [0.39, 0.54]]
          : [[0.18, 0.68], [0.36, 0.64], [0.54, 0.54]];
      const nodeTs = isDandelion ? [] : leafSpecs.map(([lt]) => lt);

      // 36 evenly sampled points along the smooth parametric heart curve + 88 tubular segments -> velvety smooth arch, zero corners!
      const pts = Array.from({ length: 36 }, (_, i) => {
        const u = Math.PI - (i / 35) * (Math.PI - uTip);
        const hu = heartUnit(u);
        return new THREE.Vector3(s * hu.hx * archX, -0.02 + hu.hy * heightY, 0.028 * (1 - u / Math.PI));
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const branchMat = isWoody ? kit.part("bark") : isDandelion ? kit.stem : kit.branch;
      const stemMesh = new THREE.Mesh(
        organicBranchTube(curve, 88, girth * 1.24, girth * 0.76, 12, nodeTs, !isDandelion),
        branchMat,
      );
      stemMesh.castShadow = true;
      plant.add(stemMesh);

      // Delicate recurved botanical rose prickles alternating along the cane between leaf nodes (roses only)
      if (kind === "rose" && !form) {
        const thornSpecs: readonly [number, number][] = [
          [0.11, 0.25], [0.27, -0.35], [0.45, 0.3], [0.62, -0.22], [0.73, 0.28],
        ];
        for (const [tt, zSwing] of thornSpecs) {
          curve.getPointAt(tt, nodePos);
          curve.getTangentAt(tt, leafTangent).normalize();
          curveOut.set(s * leafTangent.y, -s * leafTangent.x, zSwing).normalize();
          const thornMesh = new THREE.Mesh(thornGeo, kit.thorn);
          const localR = THREE.MathUtils.lerp(girth * 1.24, girth * 0.76, tt);
          thornMesh.position.copy(nodePos).addScaledVector(curveOut, localR * 0.82);
          // Point thorn outward along +Y and hook its recurved tip (-Z) backward along -leafTangent like real rose prickles!
          leafZ.copy(leafTangent).addScaledVector(curveOut, -leafTangent.dot(curveOut)).normalize();
          leafX.crossVectors(curveOut, leafZ).normalize();
          leafBasis.makeBasis(leafX, curveOut, leafZ);
          thornMesh.quaternion.setFromRotationMatrix(leafBasis);
          thornMesh.scale.setScalar(0.85 + (1 - tt) * 0.3);
          thornMesh.castShadow = true;
          plant.add(thornMesh);
        }
      }

      // Align each big lush bloom directly along its curving stem tip tangent (+ gentle forward turn toward viewer)
      curve.getTangent(1, tipTangent).normalize();
      bloomDir.copy(tipTangent);
      bloomDir.z += isSunflower ? 0.46 : 0.24;
      bloomDir.normalize();

      const tip = pts[pts.length - 1];
      head.position.copy(tip);
      head.quaternion.setFromUnitVectors(upVec, bloomDir);
      head.rotateY(s * -0.14);
      head.updateMatrix();
      plant.add(head);
      blooms.push(head);

      const joint = neckOf(kit, head, girth, 0.13);
      plant.add(joint.receptacle);

      // Botanically accurate, non-clipping leaves growing FORWARD-AND-OUTWARD along the curving branch's natural bend!
      // Each non-basal leaf attaches via a slender petiole stalk from its swollen node so NO leaflet ever cuts across the cane.
      const leaf = isDandelion ? kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) : leafFor(kit, kind);
      leafSpecs.forEach(([lt, scL], idx) => {
        curve.getPointAt(lt, nodePos);
        curve.getTangentAt(lt, leafTangent).normalize();
        const localR = THREE.MathUtils.lerp(girth * 1.24, girth * 0.76, lt);
        // True 2D convex-outward normal of the curving heart branch (strictly away from the heart's inner cavity)
        curveOut.set(s * leafTangent.y, -s * leafTangent.x, 0).normalize();
        const zWave = idx === 1 ? 0.16 : 0.08;
        if (isDandelion) {
          leafDir.set(s * 0.9, 0.34, 0.2).normalize();
        } else if (isStrap) {
          // Strap leaves (tulip, lily, lotus) sheath upward and peel gracefully outward along the lower bend
          leafDir.copy(leafTangent).multiplyScalar(0.76).addScaledVector(curveOut, 0.64).add(new THREE.Vector3(0, 0, zWave)).normalize();
        } else {
          // Compound/broad leaves sweep naturally ~46° forward-and-outward along the curving cane's growth direction
          leafDir.copy(leafTangent).multiplyScalar(0.66).addScaledVector(curveOut, 0.74).add(new THREE.Vector3(0, 0, zWave)).normalize();
        }

        // Real botanical petiole bridge connecting the swollen node to the leaf base so leaflets start cleanly clear of the cane
        const petioleLen = isDandelion ? localR * 0.65 : isStrap ? localR * 0.8 + 0.015 : localR * 1.25 + 0.072;
        if (!isDandelion && !isStrap) {
          const petiole = new THREE.Mesh(petioleGeo, branchMat);
          petioleMid.copy(nodePos).addScaledVector(leafDir, localR * 0.55);
          petiole.position.copy(petioleMid);
          petiole.quaternion.setFromUnitVectors(upVec, leafDir);
          petiole.scale.set(localR * 0.34, petioleLen - localR * 0.45 + 0.018, localR * 0.34);
          petiole.castShadow = true;
          plant.add(petiole);
        }

        const lm = new THREE.Mesh(leaf, kit.green);
        lm.position.copy(nodePos).addScaledVector(leafDir, petioleLen);
        // Natural 3D sunlit leaf-blade tilt (tilted slightly upward toward the sun & outward around the arch — exact mirror twins!)
        sunFace.set(s * 0.2, 0.36, 0.91).normalize();
        leafZ.copy(sunFace).addScaledVector(leafDir, -sunFace.dot(leafDir)).normalize();
        leafX.crossVectors(leafDir, leafZ).normalize();
        leafBasis.makeBasis(leafX, leafDir, leafZ);
        lm.quaternion.setFromRotationMatrix(leafBasis);
        lm.scale.setScalar(scL);
        lm.castShadow = true;
        plant.add(lm);
      });

      heartGroup.add(plant);
      swaying.push({ object: plant, phase: sideIdx * 1.4 });
    }
    top = new THREE.Vector3(0, heightY + 0.18, 0);
    return {
      group, base: 0, floats: false, pedestal: false,
      view: { above: 0.92, distance: Math.max(4.15, archX * 4.2), elevation: 0.14, radius: archX + 0.36 },
      blooms, accent: accent ?? toneFor("red", spec.shade, "rose"),
      spots: [new THREE.Vector3(-(archX + 0.2), 0, 0.55), new THREE.Vector3(archX + 0.2, 0, 0.55)],
      top,
      stage: new THREE.Vector3(0, 0, 0.95),
      animate(t) {
        kit.wind.value = t;
        swaying.forEach((s, idx) => {
          const dir = idx === 0 ? -1 : 1;
          s.object.rotation.z = Math.sin(t * 1.15 + s.phase * 0.35) * 0.02 + dir * Math.sin(t * 0.75) * 0.009;
        });
      },
    };
  }

  // SPECIAL MODE B: Single hero flower (rose, gumamela/hibiscus, tulip, sunflower, peony, lily, orchid…) standing tall
  // in an endless rolling meadow — same cinematic low-angle macro camera & continuous wind-peeling petals as singleDandelion!
  if (spec.count === 1 && !allDandelions) {
    const { kind, tone, form } = pick(0);
    accent = tone;
    const blowing = spec.effects.includes("petals");
    const night = spec.sky === "night";
    const rootX = blowing ? 0.34 : 0;
    const rootZ = 0.02;
    const tall = kind === "sunflower" ? 1.48 : blowing ? 1.40 : 1.32;
    const localHeadX = blowing ? -0.10 : 0.04;
    const headX = rootX + localHeadX;
    const girth = 0.027 * stemWeight(kind, form);

    const stemPivot = new THREE.Group();
    stemPivot.position.set(rootX, 0, rootZ);
    group.add(stemPivot);

    const headPos = new THREE.Vector3(localHeadX, tall, 0.02);
    const heroVariant = !form && (kind === "rose" || kind === "peony") ? HERO_ROSE : headVariants[kind] - 1;
    const liveFlower = blowing
      ? makeLiveSheddingFlowerHead({
          kind,
          form,
          variant: heroVariant,
          seed: spec.seed + 19,
          tone,
          sky: spec.sky,
          petalMaterial: kit.petalMaterials(tone),
          partMaterial: part => kit.part(part),
          direction: -1,
        })
      : null;
    const head = liveFlower ? liveFlower.object : flower(kit, kind, tone, heroVariant, form);
    head.position.copy(headPos);
    const baseHeadZ = blowing ? 0.08 : -0.04;
    head.rotation.set(kind === "sunflower" ? 0.48 : 0.24, blowing ? -0.14 : -0.08, baseHeadZ, "YXZ");
    const bloomScale = (blowing ? 1.14 : 1.10) * headScale[kind] * (liveFlower && form ? formScale[form] : 1);
    head.scale.setScalar(bloomScale);
    stemPivot.add(head);
    head.updateMatrix();
    blooms.push(head);
    if (liveFlower) group.userData.liveSheddingPetals = true;

    const joint = neckOf(kit, head, girth, 0.18);
    stemPivot.add(joint.receptacle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(blowing ? 0.03 : -0.03, tall * 0.35, -0.01),
      new THREE.Vector3(blowing ? -0.04 : 0.02, tall * 0.72, 0.02),
      ...joint.points,
    ]);
    const stemMesh = new THREE.Mesh(taperedTube(curve, 38, girth * 1.16, girth * 0.74, 8), kit.stem);
    stemMesh.castShadow = true;
    stemPivot.add(stemMesh);

    const leaf = leafFor(kit, kind);
    const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
    for (let l = 0; l < 4; l++) {
      const lt = strap ? 0.12 + l * 0.12 : 0.22 + l * 0.15;
      curve.getPointAt(lt, nodePos);
      const lm = new THREE.Mesh(leaf, kit.green);
      lm.position.copy(nodePos);
      lm.rotation.set(-(strap ? 0.42 : 0.78) - l * 0.06, l * 2.39996 + 0.4, 0, "YXZ");
      lm.scale.setScalar(0.84 - l * 0.08);
      lm.castShadow = true;
      stemPivot.add(lm);
    }

    top = new THREE.Vector3(headX, tall + 0.36, rootZ + 0.02);
    return {
      group, base: 0, floats: false, pedestal: false,
      view: night && blowing
        ? { above: 1.22, distance: 3.35, elevation: 0.04, radius: 0.92 }
        : blowing
          ? { above: 1.18, distance: 3.12, elevation: 0.04, radius: 0.86 }
          : { above: 1.08, distance: 3.45, elevation: 0.08, radius: 0.92 },
      pitch: blowing ? -0.055 : -0.025,
      ...(blowing ? { frame: { top: tall + 0.56, minX: -0.92, maxX: 0.68, front: 0.32 } } : {}),
      blooms, accent,
      spots: [new THREE.Vector3(-0.78, 0, 0.55), new THREE.Vector3(0.78, 0, 0.55)],
      top,
      stage: new THREE.Vector3(-0.55, 0, 0.85),
      animate(t) {
        kit.wind.value = t;
        const gust = liveFlower ? liveFlower.gustAt(t) : 0.25;
        stemPivot.rotation.z = blowing ? (0.025 + gust * 0.072 + Math.sin(t * 1.45) * (0.012 + 0.016 * gust)) : Math.sin(t * 1.25) * 0.03;
        stemPivot.rotation.x = Math.cos(t * 0.95) * 0.015;
        head.rotation.z = baseHeadZ + (blowing ? gust * 0.042 + Math.sin(t * 1.9 + 0.4) * 0.018 : Math.sin(t * 1.25) * 0.022);
        liveFlower?.update(t);
      },
    };
  }
  // SPECIAL MODE C: Photorealistic 1:1 Centerpiece 3D Oak Tree ("Realistic 3D Oak Tree" by @thebuggeddev) towering
  // 6x-10x taller than the meadow flowers & characters below, with ~224k real individual 3D leaves & live branch physics!
  if (spec.heroTree) {
    const ht = spec.heroTree;
    const TREE_Z = -0.45;
    const TREE_H = 6.6; // Monumental 7x-10x taller than the realistic meadow flowers & characters underneath!
    const accentColor = toneFor(spec.colors[0] ?? (ht.season === "sakura" ? "pink" : "red"), spec.shade, "rose").body;
    const heavyStacked =
      spec.effects.includes("aurora") ||
      Boolean(spec.fog || spec.weather.includes("mist")) ||
      (spec.effects.includes("shootingstars") && spec.creatures.length > 0) ||
      (spec.creatures.length >= 2 && spec.weather.length > 0);
    const heroOak = buildHeroOakTree({
      season: ht.season,
      color: ht.color,
      blossoms: ht.blossoms,
      hangingLanterns: ht.hangingLanterns,
      fairyLights: ht.fairyLights,
      torches: ht.torches,
      swing: ht.swing,
      carvedHeart: ht.carvedHeart,
      carvedText: ht.carvedText,
      wishRibbons: ht.wishRibbons,
      wisteria: ht.wisteria,
      windChimes: ht.windChimes,
      fireflyJars: ht.fireflyJars,
      picnic: ht.picnic,
      campfire: ht.campfire,
      stonePath: ht.stonePath,
      sunbeams: ht.sunbeams,
      accentHex: accentColor,
      height: TREE_H,
      lite: !dense,
      heavyScene: heavyStacked,
      night: spec.sky === "night",
      sunset: spec.sky === "sunset" || spec.sky === "dawn",
      snow: spec.weather.includes("snow") || ht.season === "winter",
      seed: spec.seed,
      wind: kit.wind,
    });
    heroOak.group.position.set(0, 0, TREE_Z);
    group.add(heroOak.group);
    group.userData.heroOak = heroOak;

    // Stage characters (WALL-E, EVE, Jirachi, Bulbasaur, Snowman, cats, people) naturally in front of the trunk under the boughs!
    const STAGE = { x: 0, z: 2.05 };
    const zone = robotZone(spec, STAGE);
    // Keep exposed flared oak roots clearly visible (just like @thebuggeddev's reference!)
    const trunkBlock = (cx: number, cz: number) => Math.hypot(cx, cz - TREE_Z) < 0.92;
    const plants: Disc[] = [{ x: 0, z: TREE_Z, r: 0.92 }];

    // 26 realistic petite meadow 3D hero flowers encircling the oak's flared roots (6x-10x smaller than the giant tree!)
    const heroCount = dense ? 26 : 16;
    for (let i = 0; i < heroCount; i++) {
      const { kind, tone, form } = pick(i);
      accent ??= tone;
      const a = i * 2.39996 + rnd() * 0.45;
      const d = 1.08 + Math.sqrt((i + 0.5) / heroCount) * 3.1;
      let x = Math.cos(a) * d, z = TREE_Z + Math.sin(a) * d * 0.88;
      if (trunkBlock(x, z) || zone.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 0.28)) {
        const alt = a + Math.PI * 0.65;
        x = Math.cos(alt) * (d + 0.45);
        z = TREE_Z + Math.sin(alt) * (d + 0.45) * 0.88;
      }
      if (trunkBlock(x, z) || zone.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 0.26)) continue;
      plants.push({ x, z, r: 0.22 });

      const plant = new THREE.Group();
      plant.position.set(x, 0, z);
      const sunflower = kind === "sunflower";
      const isDandelion = form === "dandelion";
      const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
      // Authentic delicate meadow flower height (0.28..0.52) so the 6.6-unit oak towers like a real 13m giant oak!
      const tall = (sunflower ? 0.50 : isDandelion ? 0.28 : 0.30) + rnd() * 0.16;
      const lean = sunflower ? 0.06 : (rnd() - 0.5) * 0.04;
      const headTilt = sunflower ? 1.05 : isDandelion ? 0.16 : 0.38;
      const girth = 0.011 * stemWeight(kind, form);
      const joint = neckOf(kit, poseOf(new THREE.Vector3(0, tall, lean), headTilt), girth, sunflower ? 0.11 : 0.07);
      plant.add(joint.receptacle);
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3((rnd() - 0.5) * 0.03, tall * 0.44, lean * 0.3),
        ...joint.points,
      ]);
      const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 14, girth * 1.1, girth * 0.7, 6), kit.stem);
      stemMesh.castShadow = true;
      plant.add(stemMesh);

      const leaf = isDandelion ? kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) : leafFor(kit, kind);
      for (let l = 0; l < 2; l++) {
        stemCurve.getPointAt(0.24 + l * 0.24, nodePos);
        const lm = new THREE.Mesh(leaf, kit.green);
        lm.position.copy(nodePos);
        lm.rotation.set(-(strap ? 0.42 : 0.80), i * 1.7 + l * 2.4, 0, "YXZ");
        lm.scale.setScalar(0.30 - l * 0.05);
        plant.add(lm);
      }
      const head = flower(kit, kind, tone, isDandelion ? i % 3 : headVariants[kind] - 1, form);
      head.position.set(0, tall, lean);
      head.rotation.x = headTilt;
      head.scale.setScalar((sunflower ? 0.32 : isDandelion ? 0.30 : 0.27) * headScale[kind] * (0.86 + rnd() * 0.26));
      plant.add(head);
      plant.rotation.y = Math.atan2(-x, 4.8 - z) * 0.25;
      group.add(plant);
      blooms.push(head);
      swaying.push({ object: plant, phase: rnd() * 10 });
    }

    // 48 midground 3D stems weaving seamlessly from the root carpet into the vast instanced flower planet!
    const midTarget = dense ? 48 : 24;
    for (let k = 0, tries = 0; k < midTarget && tries < 600; tries++) {
      const a = rnd() * Math.PI * 2;
      const d = 1.25 + Math.pow(rnd(), 0.78) * 4.1;
      const x = Math.cos(a) * d, z = TREE_Z + Math.sin(a) * d * 0.92;
      if (trunkBlock(x, z) || zone.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 0.24) || plants.some(q => Math.hypot(q.x - x, q.z - z) < 0.20)) continue;
      plants.push({ x, z, r: 0.18 });
      const { kind, tone, form } = pick(k + heroCount);
      accent ??= tone;
      const sunflower = kind === "sunflower";
      const isDandelion = form === "dandelion";
      const tall = (sunflower ? 0.44 : 0.26) + rnd() * 0.14;
      const tilt = sunflower ? 0.95 : 0.36;
      const plant = new THREE.Group();
      plant.position.set(x, 0, z);
      const head = flower(kit, kind, tone, isDandelion ? k % 3 : headVariants[kind] - 1, form);
      head.position.set(0, tall, 0);
      head.rotation.x = tilt;
      head.scale.setScalar((sunflower ? 0.26 : 0.23) * headScale[kind] * (0.85 + rnd() * 0.28));
      const girth = 0.0085 * stemWeight(kind, form);
      const joint = neckOf(kit, poseOf(new THREE.Vector3(0, tall, 0), tilt), girth, 0.06);
      const stalk = new THREE.Mesh(taperedTube(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3((rnd() - 0.5) * 0.03, tall * 0.45, 0), ...joint.points]), 10, girth * 1.1, girth * 0.7, 5), kit.stem);
      plant.add(stalk, joint.receptacle, head);
      group.add(plant);
      swaying.push({ object: plant, phase: rnd() * 10 });
      k++;
    }

    const treeTop = new THREE.Vector3(0, TREE_H + 0.15, TREE_Z);
    return {
      group,
      base: 0,
      floats: false,
      pedestal: false,
      ready: heroOak.ready,
      view: { above: 3.05, distance: 13.8, elevation: 0.46, radius: 4.35 },
      frame: { top: TREE_H + 0.2, minX: -4.4, maxX: 4.4, front: 2.9 },
      blooms,
      accent: accent ?? toneFor("pink", spec.shade, "rose"),
      spots: [new THREE.Vector3(-1.55, 0, 1.45), new THREE.Vector3(1.65, 0, 1.35)],
      top: treeTop,
      stage: new THREE.Vector3(0, 0, 2.05),
      animate(t) {
        kit.wind.value = t;
        heroOak.update(t);
        for (const s of swaying) {
          s.object.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.045;
          s.object.rotation.x = Math.sin(t * 0.8 + s.phase * 1.3) * 0.03;
        }
      },
    };
  }
  // WALL-E and EVE stand at the front of the meadow: when they're in the gift, the flowers leave them a clearing.
  const STAGE = { x: 0, z: 1.2 }, zone = robotZone(spec, STAGE), clearing = zone.length ? 1 : 0;
  const plants: Disc[] = [];
  for (let i = 0; i < spec.count; i++) {
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    let a = i * 2.39996 + rnd() * 0.4;
    const d = Math.sqrt((i + 0.5) / spec.count) * (R - 0.35);
    // Out of the robots' clearing AND strictly off any dirt footpath, turning round the meadow until clear.
    const blocked = (b: number) => {
      const cx = Math.cos(b) * d, cz = Math.sin(b) * d;
      return Boolean(avoidPath?.(cx, cz))
        || zone.some(q => Math.hypot(cx - q.x, cz - q.z) < q.r + 0.3)
        || (clearing > 0 && plants.some(q => Math.hypot(cx - q.x, cz - q.z) < 0.34));
    };
    const start = a;
    for (let turn = 0; turn < 18 && blocked(a); turn++) a += 0.35;
    // Still in the robots' way or on the path: move cleanly to the open grass on the opposite side.
    if (zone.some(q => Math.hypot(Math.cos(a) * d - q.x, Math.sin(a) * d - q.z) < q.r + 0.3)) a = Math.atan2(-Math.abs(Math.sin(start)), Math.cos(start));
    let x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (avoidPath?.(x, z)) x = Math.abs(x) + 0.45;
    plants.push({ x, z, r: 0.34 });
    const plant = new THREE.Group();
    plant.position.set(x, heightAt(x, z), z);
    const sunflower = kind === "sunflower";
    const isDandelion = form === "dandelion";
    const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
    const tall = (sunflower ? 1.15 : isDandelion ? 0.52 : 0.58) + rnd() * (isDandelion ? 0.42 : 0.28);
    const lean = sunflower ? 0.12 : isDandelion ? (rnd() - 0.5) * 0.08 : 0.03;
    const bowX = (rnd() - 0.5) * (isDandelion ? 0.09 : 0.06);
    const headTilt = sunflower ? 1.2 : isDandelion ? 0.14 + rnd() * 0.18 : 0.45;
    const girth = 0.02 * stemWeight(kind, form), joint = neckOf(kit, poseOf(new THREE.Vector3(0, tall, lean), headTilt), girth, sunflower ? 0.22 : 0.12);
    plant.add(joint.receptacle);
    const stemPoints = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(bowX, tall * (sunflower ? 0.45 : 0.42), lean * 0.3), ...joint.points];
    const stemCurve = new THREE.CatmullRomCurve3(stemPoints);
    const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 24, girth * 1.1, girth * 0.7, 7), kit.stem);
    stemMesh.castShadow = true;
    plant.add(stemMesh);

    const leaf = isDandelion ? kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) : leafFor(kit, kind);
    const leafCount = sunflower ? 5 : isDandelion ? 4 : 3;
    const baseYaw = (i * 1.7 + rnd() * 0.5) % (Math.PI * 2);
    for (let l = 0; l < leafCount; l++) {
      const frac = l / Math.max(1, leafCount - 1);
      const t = isDandelion ? 0.03 + frac * 0.07 : strap ? 0.14 + frac * 0.38 : sunflower ? 0.22 + frac * 0.6 : 0.24 + frac * 0.48;
      stemCurve.getPointAt(t, nodePos);
      const leafMesh = new THREE.Mesh(leaf, kit.green);
      leafMesh.position.copy(nodePos);
      const yaw = baseYaw + l * 2.39996 + (rnd() - 0.5) * 0.16;
      const pitch = isDandelion ? 1.12 + rnd() * 0.18 : strap ? 0.38 + frac * 0.14 : sunflower ? 0.76 + (1 - frac) * 0.14 : 0.82 + (1 - frac) * 0.12;
      leafMesh.rotation.set(-pitch, yaw, (rnd() - 0.5) * 0.06, "YXZ");
      const leafScale = isDandelion ? 0.62 + rnd() * 0.22 : sunflower ? 0.82 - frac * 0.3 : strap ? 0.58 - frac * 0.08 : 0.68 - frac * 0.14;
      leafMesh.scale.setScalar(leafScale);
      leafMesh.castShadow = true;
      plant.add(leafMesh);
    }
    const head = flower(kit, kind, tone, isDandelion ? i % 3 : headVariants[kind] - 1, form);
    // A sunflower head is heavy: it faces outward and nods forward instead of looking at the sky.
    head.position.set(0, tall, lean); head.rotation.x = headTilt; head.scale.setScalar((sunflower ? 0.62 : isDandelion ? 0.54 : 0.5) * headScale[kind]);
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
      .filter(([x, z]) => !avoidPath?.(x, z))
      .map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z)),
    [...plants, ...zone], 4, 0.16);
  const fieldTarget = allDandelions ? 84 : 26;
  const field: Disc[] = [...plants.map(p => ({ ...p, r: allDandelions ? 0.2 : 0.28 })), ...zone, ...frogSpots.map(f => ({ x: f.x, z: f.z, r: 0.3 }))];
  for (let k = 0, tries = 0; k < fieldTarget && tries < 1600; tries++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * (allDandelions ? 1.98 : 1.5) * Math.PI, d = R * ((allDandelions ? 0.32 : 0.55) + rnd() * 1.15), x = Math.cos(a) * d, z = Math.sin(a) * d;
    // Inside the camera's frame (for dandelions, weave right into the foreground grass too!), clear of the footpath and every other plant.
    if (z > (allDandelions ? 1.45 : 0.55) || Math.hypot(x, z * 0.4) > (allDandelions ? 1.98 : 1.85) || avoidPath?.(x, z) || field.some(q => Math.hypot(q.x - x, q.z - z) < q.r + (allDandelions ? 0.13 : 0.16))) continue;
    field.push({ x, z, r: allDandelions ? 0.13 : 0.16 });
    const { kind, tone, form } = pick(k + spec.count);
    const plant = new THREE.Group(), far = Math.min(1, d / (R * 1.6)), sunflower = kind === "sunflower", isDandelion = form === "dandelion";
    const tall = (sunflower ? 0.95 : isDandelion ? 0.46 : 0.5) * (1 - 0.18 * far) + rnd() * (isDandelion ? 0.52 : 0.15), tilt = sunflower ? 1.1 : isDandelion ? 0.12 + rnd() * 0.18 : 0.4;
    plant.position.set(x, heightAt(x, z), z);
    const head = flower(kit, kind, tone, isDandelion ? k % 3 : headVariants[kind] - 1, form);
    head.position.set(0, tall, 0); head.rotation.x = tilt;
    head.scale.setScalar((sunflower ? 0.42 : isDandelion ? 0.44 : 0.36) * headScale[kind] * (1 - 0.24 * far));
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
    group, base: 0, floats: false, pedestal: false,
    view: allDandelions
      ? { above: 0.92, distance: 6.1, elevation: 0.44, radius: 1.95 }
      : { above: 1.05, distance: 7, elevation: 0.75, radius: 1.85 },
    blooms, accent: accent!,
    spots: frogSpots,
    top,
    stage: new THREE.Vector3(0, heightAt(0, 1.2), 1.2),
    animate(t) {
      kit.wind.value = t;
      for (const s of swaying) { s.object.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.06; s.object.rotation.x = Math.sin(t * 0.8 + s.phase * 1.3) * 0.04; }
    },
  };
}

/** One small full-body single flower (slender green stem + leaves + calyx + delicate bloom) rooted at y = 0, sized realistically beside a house. */
export function gardenFlower(kit: Kit, kind: FlowerKind, tone: Tone, variant: number, form: FlowerForm | undefined, height = 0.26, lean = 0.025) {
  const group = new THREE.Group();
  const girth = 0.0095 * stemWeight(kind, form);
  const tilt = kind === "sunflower" || kind === "daisy" ? 0.95 : kind === "tulip" || kind === "lily" ? 0.18 : 0.34;
  const top = new THREE.Vector3(lean, height, lean * 0.6);
  const joint = neckOf(kit, poseOf(top, tilt), girth, Math.min(0.055, height * 0.22));
  const mid = new THREE.Vector3(lean * 0.45, height * 0.5, lean * 0.25);
  group.add(stem(kit, [new THREE.Vector3(0, 0, 0), mid, ...joint.points], girth), joint.receptacle);

  // Two opposing delicate sculpted leaves along the slender stem so every flower reads as a real complete plant
  const leafGeo = leafFor(kit, kind);
  const lScale = 0.15 + height * 0.22;
  for (const [f, yaw, pitch] of [[0.34, 1.25, -0.78], [0.58, -1.35, -0.68]] as [number, number, number][]) {
    const lf = new THREE.Mesh(leafGeo, kit.green);
    lf.position.set(lean * f * 0.5, height * f, lean * f * 0.3);
    lf.rotation.set(pitch, yaw, 0, "YXZ");
    lf.scale.setScalar(lScale);
    lf.castShadow = true;
    group.add(lf);
  }

  const head = flower(kit, kind, tone, variant, form);
  const sc = Math.max(0.11, height * 0.52) * headScale[kind];
  head.position.copy(top);
  head.rotation.x = tilt;
  head.scale.setScalar(sc);
  group.add(head);
  return { group, head };
}

/** One small stem of the gift's flower, to be held in a hand or vine. Stands on its cut end, facing +y. */
export function heldFlower(spec: FlowerSpec, kit: Kit, flowerIndex?: number, colorOverride?: ColorName) {
  const idx = flowerIndex ?? (spec.held ?? 0);
  const { kind, form } = spec.flowers[Math.min(idx, spec.flowers.length - 1)];
  const colorName = colorOverride
    ?? (spec.colors.length > 1 && flowerIndex !== undefined
      ? spec.colors[Math.min(flowerIndex, spec.colors.length - 1)]
      : heldColor(spec));
  const tone = toneFor(colorName, spec.shade, kind);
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
  const tall = robots.some(c => c.species === "EVE"), snowman = robots.some(c => c.species === "Snowman"), bulbasaur = robots.some(c => c.species === "Bulbasaur");
  // When EVE flies, the camera stands back to keep her whole flight in view.
  const flying = Boolean(spec.moves?.some(m => m.move === "fly"));
  // the snowman's bigger moves need headroom: a jump, a sneeze that sends his head up, his pieces hanging apart in the air.
  const leaping = snowman && Boolean(spec.moves?.some(m => m.robot === "Snowman" && ["jump", "sneeze", "fallapart"].includes(m.move)));
  // All three stand in a row (WALL-E, EVE, then the snowman): the stage slides left so the row is centered.
  const places = castPlaces(robots.map(c => c.species as Robot)), middle = trio ? (Math.min(...places.map(p => p.x)) + Math.max(...places.map(p => p.x))) / 2 : 0;
  const festiveDisplay = Boolean(spec.robotFestive?.display);
  const festiveHat = Boolean(spec.robotFestive?.hat);
  const closeUp = snowman && !pair
    ? leaping ? { above: 0.66, distance: 4.5, elevation: 0.42, radius: 0.82 } : { above: 0.5, distance: 3.7, elevation: 0.42, radius: 0.68 }
    : bulbasaur && !pair
      ? { above: 0.48, distance: 3.55, elevation: 0.44, radius: 0.68 }
      : {
          above: (tall || snowman ? 0.62 : 0.46) + (festiveHat ? 0.14 : 0),
          distance: (trio ? 5.3 : pair ? 4.3 : 3.4) + (festiveDisplay ? 1.55 : festiveHat ? 0.65 : 0),
          elevation: 0.42,
          radius: Math.max(trio ? 1.55 : pair ? 1.12 : 0.6, festiveDisplay ? 2.05 : festiveHat ? 0.88 : 0),
        };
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
export function carriedBouquet(spec: FlowerSpec, kit: Kit, hold?: CharacterHold) {
  const targetFlower = hold ? spec.flowers[Math.min(hold.flowerIdx, spec.flowers.length - 1)] : undefined;
  const scopedSpec: FlowerSpec = hold && targetFlower
    ? {
        ...spec,
        flowers: [targetFlower],
        kinds: [targetFlower.kind],
        colors: hold.color ? [hold.color] : spec.colors,
        count: hold.count ?? spec.count,
      }
    : spec;
  const made = bouquet({ ...scopedSpec, setting: "bouquet", bare: undefined, carry: undefined, holder: undefined, holds: undefined, moves: undefined, creatures: [], unbox: undefined, bursts: undefined, burstTints: undefined, wrapShape: undefined, sleeve: undefined, studio: undefined, tie: spec.tie === "long" ? undefined : spec.tie }, kit);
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
 * Hubtown / BloomZone2-inspired zero-cost baked environmental ground-bounce radiance pool:
 * Casts rich analytical inverse-distance glow (`1 / (d + CORE + TAIL*d^2)`) across surrounding sand, grass & water
 * in the exact flower/aurora hue — 1 draw call, zero shadows, works identically across WebGPU & WebGL2 at 60 FPS!
 */
function makeGroundRadiancePool(color: THREE.Color, radius: number, strength: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uColor: { value: color.clone() },
      uStrength: { value: strength },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uStrength;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        if (d >= 1.0) discard;
        // BloomZone2 analytic inverse-distance light falloff: crisp inner radiance pool + wide atmospheric bounce wash!
        float pulse = 0.94 + 0.06 * sin(uTime * 1.45);
        float core = 0.14 / (d * d * 5.2 + 0.16);
        float wide = pow(1.0 - smoothstep(0.0, 1.0, d), 2.35);
        float edgeFade = 1.0 - smoothstep(0.58, 1.0, d);
        float glow = (core * 0.42 + wide * 0.58) * edgeFade * uStrength * pulse;
        gl_FragColor = vec4(uColor * glow, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noAO = true;
  mesh.userData.noInk = true;
  mesh.userData.noFrame = true;
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Grounds a multi-bloom branching spray directly into a continuous lush meadow base (NO floating turf pancake!).
 */
function onGroundedMeadow(plant: Arrangement, spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const rnd = random(spec.seed + 211);
  const patch = new THREE.Group();
  const base = plant.base;
  const bladeGeo = kit.geometry("meadow:blade", meadowBlade);
  const count = dense ? 260 : 150;
  const tufts = new THREE.InstancedMesh(bladeGeo, kit.blade, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.05 + Math.pow(rnd(), 0.7) * 0.95;
    at.set(Math.cos(a) * r, base - 0.01, Math.sin(a) * r);
    q.setFromEuler(e.set((rnd() - 0.5) * 0.42, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.42));
    sc.set(0.88, 0.48 + rnd() * 0.62, 0.88);
    tufts.setMatrixAt(i, m.compose(at, q, sc));
    const f = 0.78 + rnd() * 0.34;
    tufts.setColorAt(i, tint.setRGB(f * 0.96, f, f * 0.9));
  }
  tufts.userData.noFrame = true;
  tufts.userData.noAO = true;
  patch.add(tufts);
  const wrapped = new THREE.Group();
  wrapped.add(patch);
  wrapped.add(plant.group);
  const tallest = boundsOf(wrapped).max.y;
  const extra = Math.max(0, tallest - 0.75);
  const own = plant.animate;
  return {
    ...plant,
    group: wrapped,
    base,
    floats: false,
    pedestal: false,
    pitch: 0.02,
    view: {
      above: plant.view.above + extra * 0.45,
      distance: plant.view.distance * 0.88 + extra * 1.35,
      elevation: 0.14,
      radius: Math.max(plant.view.radius, 1.05),
    },
    top: plant.top.clone().setY(Math.max(plant.top.y, tallest)),
    animate(t, cam) {
      kit.wind.value = t;
      own?.(t, cam);
    },
  };
}

/**
 * Plants a single flower or spray directly into a small, grounded volcanic/arctic sandy shoreline spit
 * emerging naturally out of the aurora-reflecting mirror lake (NO floating turf pancake!):
 *  · Sculpted wet-to-dry dark arctic sandbar sloping softly beneath the water's edge
 *  · Nestled smooth shoreline stones + delicate tufts of coastal grass tucked right at the stem base
 *  · Low-angle aesthetic editorial camera framing showing both the hero bloom and the full sweeping aurora sky!
 */
function onAuroraShore(plant: Arrangement, spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const rnd = random(spec.seed + 313);
  const shoreGroup = new THREE.Group();
  const base = plant.base; // y = -1.95 (exact stem foot)
  const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  const shoreR = (a: number) => 2.35 * (1 + 0.14 * Math.sin(2 * a + k[0]) + 0.09 * Math.sin(3 * a + k[1]) + 0.05 * Math.sin(5 * a + k[2]));
  const heightAt = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    const edge = shoreR(Math.atan2(z, x));
    const u = d / edge;
    // Gently domed sandy crown (+0.20m) sloping smoothly into dark wet shoreline (0.0m) and submerged lakebed (-0.42m)
    const dome = 0.20 * Math.exp(-u * u * 1.75) - 0.36 * THREE.MathUtils.smoothstep(u, 0.62, 1.48);
    const ripple = (Math.sin(x * 3.8 + k[0]) * Math.cos(z * 3.4 + k[1])) * 0.018 * (1 - Math.min(1, u * 0.6));
    return base + dome + ripple;
  };

  // Sculpted sandbar mesh with fine wet-to-dry shoreline vertex shading + procedural micro sand grain
  const segs = dense ? 72 : 48;
  const sandGeo = new THREE.CircleGeometry(3.45, segs).rotateX(-Math.PI / 2);
  // Subdivide radially for smooth organic shoreline slope
  const radialRings = dense ? 24 : 16;
  sandGeo.dispose();
  const posArr: number[] = [];
  const colArr: number[] = [];
  const idxArr: number[] = [];
  const drySand = new THREE.Color("#262b30");
  const dampSand = new THREE.Color("#141a20");
  const wetShore = new THREE.Color("#091118");
  const tmpCol = new THREE.Color();

  posArr.push(0, heightAt(0, 0), 0);
  colArr.push(drySand.r, drySand.g, drySand.b);
  for (let r = 1; r <= radialRings; r++) {
    const t = Math.pow(r / radialRings, 1.15);
    const rad = t * 3.55;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const y = heightAt(x, z);
      posArr.push(x, y, z);
      const elev = y - base;
      const grain = 0.88 + rnd() * 0.24;
      if (elev > 0.06) tmpCol.copy(dampSand).lerp(drySand, THREE.MathUtils.clamp((elev - 0.06) / 0.14, 0, 1));
      else tmpCol.copy(wetShore).lerp(dampSand, THREE.MathUtils.clamp((elev + 0.08) / 0.14, 0, 1));
      tmpCol.multiplyScalar(grain);
      colArr.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }
  for (let s = 0; s < segs; s++) idxArr.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let r = 1; r < radialRings; r++) {
    const rowA = 1 + (r - 1) * segs, rowB = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      idxArr.push(rowA + s, rowA + sn, rowB + s, rowA + sn, rowB + sn, rowB + s);
    }
  }
  const beachGeo = new THREE.BufferGeometry();
  beachGeo.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
  beachGeo.setAttribute("color", new THREE.Float32BufferAttribute(colArr, 3));
  beachGeo.setIndex(idxArr);
  beachGeo.computeVertexNormals();

  const sandMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.26,
  });
  sandMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSandLocal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSandLocal = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSandLocal;\n${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float microSand = vnoise3(vSandLocal * 38.0) * 0.55 + vnoise3(vSandLocal * 95.0) * 0.45;
        float sparkle = smoothstep(0.87, 0.97, vnoise3(vSandLocal * 160.0));
        diffuseColor.rgb *= (0.82 + 0.36 * microSand);
        diffuseColor.rgb += vec3(0.08, 0.14, 0.14) * sparkle;
      `);
  };
  sandMat.customProgramCacheKey = () => "aurora-shore-sand-v1";
  const sandMesh = new THREE.Mesh(beachGeo, sandMat);
  sandMesh.receiveShadow = true;
  shoreGroup.add(sandMesh);

  // Smooth river & basalt coastal stones nestled naturally into the sand around the shoreline
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 2);
  const pPos = pebbleGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i), py = pPos.getY(i), pz = pPos.getZ(i);
    const n = 1 + 0.14 * Math.sin(px * 3.1 + pz * 2.4) * Math.cos(py * 2.7);
    pPos.setXYZ(i, px * n, py * 0.58 * n, pz * n);
  }
  pebbleGeo.computeVertexNormals();
  const stoneMat = new THREE.MeshPhysicalMaterial({ color: "#222a32", roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const stoneCount = dense ? 16 : 10;
  const stones = new THREE.InstancedMesh(pebbleGeo, stoneMat, stoneCount);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const sCol = new THREE.Color();
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2 + (rnd() - 0.5) * 0.42;
    const distFrac = i < 4 ? (0.28 + rnd() * 0.22) : (0.58 + rnd() * 0.36);
    const r = shoreR(a) * distFrac;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sz = i < 4 ? (0.09 + rnd() * 0.08) : (0.06 + rnd() * 0.13);
    at.set(x, heightAt(x, z) + sz * 0.16, z);
    q.setFromEuler(e.set((rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35));
    sc.set(sz * (0.9 + rnd() * 0.45), sz * (0.65 + rnd() * 0.35), sz * (0.85 + rnd() * 0.4));
    stones.setMatrixAt(i, m.compose(at, q, sc));
    const shade = 0.68 + rnd() * 0.55;
    stones.setColorAt(i, sCol.setRGB(0.14 * shade, 0.18 * shade, 0.22 * shade));
  }
  stones.receiveShadow = true;
  stones.castShadow = true;
  shoreGroup.add(stones);

  // Subtle organic tufts of arctic coastal grass clustered delicately near the flower stem & inner stones (never a pancake!)
  const bladeGeo = kit.geometry("meadow:blade", meadowBlade);
  const tuftCount = dense ? 240 : 140;
  const tufts = new THREE.InstancedMesh(bladeGeo, kit.blade, tuftCount);
  const tint = new THREE.Color();
  const clumpAngles = [0.2, 1.35, 2.6, 3.9, 5.15];
  for (let i = 0; i < tuftCount; i++) {
    const aroundStem = i < tuftCount * 0.55;
    let x = 0, z = 0;
    if (aroundStem) {
      const a = rnd() * Math.PI * 2;
      const r = 0.06 + Math.pow(rnd(), 0.72) * 0.58;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    } else {
      const ca = clumpAngles[i % clumpAngles.length] + (rnd() - 0.5) * 0.32;
      const r = 0.65 + rnd() * 0.55;
      x = Math.cos(ca) * r; z = Math.sin(ca) * r;
    }
    at.set(x, heightAt(x, z) - 0.015, z);
    q.setFromEuler(e.set((rnd() - 0.5) * 0.52, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.52));
    const h = aroundStem ? (0.36 + rnd() * 0.48) : (0.28 + rnd() * 0.36);
    tufts.setMatrixAt(i, m.compose(at, q, sc.set(0.85, h, 0.85)));
    const f = 0.58 + rnd() * 0.34;
    tufts.setColorAt(i, tint.setRGB(f * 0.86, f * 1.05, f * 0.96));
  }
  shoreGroup.add(tufts);

  // Plant the hero stem solidly into the sandy crown (+0.16m)
  plant.group.position.y += 0.16;
  const wrapped = new THREE.Group();
  wrapped.add(shoreGroup);
  wrapped.add(plant.group);

  const tallest = boundsOf(wrapped).max.y;
  const extra = Math.max(0, tallest - 0.85);
  const own = plant.animate;
  return {
    ...plant,
    group: wrapped,
    base: base,
    floats: false,
    pedestal: false,
    pitch: -0.04, // Subtle upward hero angle: frames the single flower proudly against the sweeping aurora sky AND mirrored lake!
    view: {
      above: 1.56 + extra * 0.45,
      distance: 4.95 + extra * 1.45,
      elevation: -0.06,
      radius: Math.max(plant.view.radius, 0.92),
    },
    cameraLimits: {
      maxTurn: 1.25,
      minTilt: -0.14,
      maxTilt: 0.44,
      minZoom: 0.58,
      maxZoom: 1.55,
    },
    top: plant.top.clone().setY(Math.max(plant.top.y + 0.16, tallest)),
    animate(t, cam) {
      kit.wind.value = t;
      own?.(t, cam);
    },
  };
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

export function buildArrangement(spec: FlowerSpec, kit: Kit, dense = false, avoidPath?: (x: number, z: number) => boolean): Arrangement {
  const built = spec.bare ? robotStage(spec) : (() => {
    switch (spec.setting) {
      case "pond": return pond(spec, kit, dense);
      case "moonpond": return moonPond(spec, dense);
      case "underwater": return underTheSea(spec, kit, dense);
      case "photobouquet": case "conebouquet": return photoBouquet(spec, kit);
      case "conecup": return coneCup(spec, kit);
      case "flowerbox": return flowerBox(spec, kit, "round");
      case "heartbox": return flowerBox(spec, kit, "heart");
      case "christmas": return christmasGift(spec, kit);
      case "diorama": return christmasDioramaArrangement(spec, kit);
      case "holidaytree": return buildHolidayTreeArrangement(spec, kit);
      case "lanternhill": return lanternHillside(spec, kit, dense);
      case "portrait": return luminousPortrait(spec, kit);
      case "waterfall": return waterfall(spec, kit, dense);
      case "meadow": return meadow(spec, kit, dense, avoidPath);
      case "vase": return vase(spec, kit);
      case "single":
        if (spec.surface === "beach") return singleStem(spec, kit);
        if (spec.flowers[0]?.form === "dandelion" && !spec.popup && !spec.surface && spec.style !== "toon") {
          return singleDandelion(spec, kit, dense);
        }
        if (!spec.popup && !spec.surface && spec.style !== "toon") {
          if (spec.effects.includes("aurora") || spec.sky === "night" || spec.effects.includes("crystaldew")) {
            return onAuroraShore(singleStem(spec, kit), spec, kit, dense);
          }
          return meadow({ ...spec, count: 1, setting: "meadow" }, kit, dense);
        }
        return onIsland(singleStem(spec, kit), spec, kit, dense);
      case "spray":
        if (spec.surface === "beach") return spray(spec, kit);
        if (spec.flowers.length > 0 && spec.flowers.every(f => f.form === "dandelion") && !spec.popup && !spec.surface && spec.style !== "toon") {
          return dandelionClump(spec, kit, dense);
        }
        if (!spec.popup && !spec.surface && spec.style !== "toon") {
          if (spec.effects.includes("aurora") || spec.sky === "night" || spec.effects.includes("crystaldew")) {
            return onAuroraShore(spray(spec, kit), spec, kit, dense);
          }
          return onGroundedMeadow(spray(spec, kit), spec, kit, dense);
        }
        return onIsland(spray(spec, kit), spec, kit, dense);
      default: return bouquet(spec, kit);
    }
  })();
  // Universal Swash coastal beach staging: ground every compatible arrangement & character scene flush on the sand
  // with a low cinematic shoreline angle and curated orbit bounds so the ocean horizon never clips.
  if (spec.surface === "beach") {
    built.surface = "beach";
    built.pedestal = false;
    built.floats = false;
    if (built.pitch === undefined) built.pitch = spec.bare ? 0.12 : 0.16;
    built.cameraLimits = {
      maxTurn: 0.56,
      minTilt: -0.02,
      maxTilt: 0.42,
      minZoom: 0.65,
      maxZoom: 1.32,
    };
  }
  if (spec.bare) return built;
  // Dew on the petals when asked for ("with morning dew"), and after rain: a few drops on each flower.
  if ((spec.effects.includes("dew") || spec.weather.includes("rain")) && built.blooms.length) {
    const rnd = random(spec.seed + 77), drop = kit.geometry("dew", () => new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const each = THREE.MathUtils.clamp(Math.round(240 / built.blooms.length), 3, 14);
    built.group.updateMatrixWorld(true);
    for (const bloom of built.blooms) bedew(bloom, drop, kit.dew, rnd, each);
  }
  // Universal luminous artistry (crystaldew, prism wisps, biolum glowing stamens/halos) applies cleanly across EVERY scene
  // (bouquets, vases, meadows, ponds, waterfalls, single stems, flower boxes, etc.) — not just dark portraits!
  const hasLuminous = spec.effects.includes("crystaldew") || spec.effects.includes("prism") || spec.effects.includes("biolum");
  if (hasLuminous && spec.setting !== "portrait" && spec.setting !== "lanternhill" && built.blooms.length) {
    const decoUpdaters: ((t: number) => void)[] = [];
    const maxDecorated = Math.min(built.blooms.length, 9);
    const compact = built.blooms.length > 2;
    for (let i = 0; i < maxDecorated; i++) {
      const fn = decorateLuminousBloom(built.blooms[i], spec, built.accent, spec.seed + 503 + i * 23, { compact });
      if (fn) decoUpdaters.push(fn);
    }
    if (decoUpdaters.length) {
      // Cast real 3D luminous bounce light from glowing flowers onto surrounding meadow grass & surfaces in darkness!
      const glowColor = spec.fluorescent
        ? new THREE.Color(spec.fluorescent)
        : spec.effects.includes("crystaldew")
          ? new THREE.Color("#c8e2ff")
          : spec.effects.includes("biolum")
            ? new THREE.Color(built.accent.body).lerp(new THREE.Color("#96b4ff"), 0.35)
            : new THREE.Color("#ffdca8");
      const bloomLight = new THREE.PointLight(glowColor, spec.sky === "night" ? (spec.fluorescent ? 1.55 : 2.05) : 1.1, 6.8, 1.5);
      bloomLight.position.set(0, Math.max(0.55, built.top.y * 0.65), 0.25);
      built.group.add(bloomLight);

      // Hubtown / BloomZone2 baked environmental ground-bounce radiance pool: bathes surrounding sand, grass & water in flower color!
      let radiancePool: THREE.Mesh | null = null;
      const groundedEnv = !built.floats && !spec.popup && spec.setting !== "vase" && spec.setting !== "bouquet" && spec.setting !== "flowerbox" && spec.setting !== "heartbox" && spec.setting !== "conecup";
      if (groundedEnv && (spec.sky === "night" || spec.sky === "sunset" || spec.sky === "dawn" || spec.effects.includes("aurora") || spec.fluorescent)) {
        const poolR = spec.setting === "meadow" ? 3.2 : 2.4;
        const poolStr = spec.fluorescent ? 0.52 : spec.effects.includes("biolum") ? 0.46 : 0.34;
        radiancePool = makeGroundRadiancePool(glowColor, poolR, poolStr);
        radiancePool.position.y = built.base + (spec.setting === "single" || spec.setting === "spray" ? 0.20 : 0.04);
        built.group.add(radiancePool);
      }

      const prevAnim = built.animate;
      built.animate = (t, cam) => {
        prevAnim?.(t, cam);
        for (const fn of decoUpdaters) fn(t);
        bloomLight.intensity = (spec.sky === "night" ? (spec.fluorescent ? 1.50 : 1.98) : 1.05) + 0.12 * Math.sin(t * 1.9);
        if (radiancePool) (radiancePool.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      };
    }
    if (!built.glow) {
      built.glow = {
        strength: spec.fluorescent ? 0.48 : spec.effects.includes("biolum") ? 0.52 : 0.42,
        radius: 0.52,
        threshold: spec.fluorescent ? 0.86 : spec.effects.includes("biolum") ? 0.82 : 0.88,
      };
    }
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
  // Dispose any Hero Oak Tree cleanly first (detaches shared prototype VBOs before freeing per-scene buffers!)
  if (group.userData.heroOak && typeof (group.userData.heroOak as { dispose?: () => void }).dispose === "function") {
    (group.userData.heroOak as { dispose: () => void }).dispose();
    group.userData.heroOak = null;
  }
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
      if (kit.owns(material) || material.userData.cached) continue;
      // (A copy shares its pictures with its original, which lets them go.)
      if (material.userData.seaCopy) { material.dispose(); continue; }
      for (const value of Object.values(material)) if (value instanceof THREE.Texture && !value.userData.shared) value.dispose();
      material.dispose();
    }
  });
}
