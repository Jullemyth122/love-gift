// A small staged world for the gift. It regrows whatever the prompt describes, and its light,
// air and motion follow the feeling behind it.
import * as THREE from "three";
import type { GiftData } from "@/lib/gift";
import { castPlaces, standAside, colorFor, heldColor, mix, themeColor, toneFor, type CinemaLook, type CreatureSize, type FlowerSpec, type Mood, type Robot, type Setting, type Sky, type SpectrumMode } from "@/lib/flower-spec";
import { petalGeometry, random, softDisc } from "./flora";
import { buildArrangement, carriedBouquet, createKit, disposeArrangement, groundSkin, heldFlower, type Arrangement, type Kit } from "./arrangements";
import { makeDandelionSeeds, makeDandelionStream } from "./dandelion";
import { robotCast } from "./robots";
import { giftPiece } from "./gifts";
import { surroundings } from "./surroundings";
import { createFieldPath, openField } from "./field";
import { buildProceduralChristmasHouse } from "./christmas-dioramas/christmasHouse";
import { buildPapercraftSantaSleighOverlay } from "./papercraft/papercraftChristmas";
import { luminousHueFor } from "./luminous";
import { undersea } from "./undersea";
import { knitFor, snowmanCast } from "./snowman";
import { JIRACHI_ROOM, jirachiCast, type JirachiFlightZone } from "./jirachi";
import { BULBASAUR_ROOM, bulbasaurCast } from "./bulbasaur";
import { wrappedPresents } from "@/lib/lexicon";
import { CAT_SCALE, STROLL_REACH, WALKER_COATS, catCast, catLook } from "./cats";
import { BLOCKY_HEIGHT, blockyCast, type BlockySkin } from "./blocky";
/** Which outfits each blocky word brings, in turn for a pair ("two blocky boys"). */
const BLOCKY_SKINS: Record<string, BlockySkin[]> = {
  "blocky boy": ["hoodie", "gardener", "knight"], "blocky girl": ["flower-dress", "artist", "astronaut"],
  "blocky knight": ["knight"], "blocky gardener": ["gardener"], "blocky artist": ["artist"], "blocky astronaut": ["astronaut"],
  "blocky bunny": ["bunny"], "blocky puppy": ["puppy"], "blocky devil": ["devil"], "blocky bear": ["bear"], "blocky frog": ["frog"],
  "blocky strawberry girl": ["strawberry"], "blocky sleepyhead": ["pajamas"], "blocky witch": ["witch"],
};
import { clouds, rain, shimmer, snow, type Layer, type Surface } from "./nature";
import { createShootingStars, type ShootingStarsLayer } from "./shooting-stars";
import { createFireworks, createNewYearSparkler, type FireworksLayer, type SparklerLayer } from "./fireworks";
import { createSkyLanterns } from "./sky-lanterns";
import { createFinish, createSky, createSkyLight, groundFor, hazeOf, robotsOutdoors, skyFor, studioSweep } from "./environment";
import { auroraPaletteFor, createAuroraSky, type AuroraSkyLayer } from "./aurora";
import { detectDeviceGpuProfile, probeWebGPUComputeDevice } from "./device-profile";
import type { ArtMode } from "./art-pass";
import { armShatterAudio, playGlassShatterSound } from "./shatter-sound";
import { paint } from "./flora";
import { amphibian, bird, butterfly, koi, type Critter, type HoverTarget } from "./creatures";
import { findPerch, reachOf, readScenery, standingDiscs, stepClear } from "./scenery";
import { aroundFlowers, createCollage, type CollageScene, type CollageTheme, type PhotoSlot } from "./collage";
import { groundProbe } from "./surface";
import type { CollageLayout, ShownPhoto } from "@/lib/collage";
import { TOON_SHADE, toonFrame, toonSweep, toonUniforms } from "./toon";
import { BOOK_INK, BOOK_PAPER, popupBook, type PopupBook } from "./popup";
import { ROOM_BACKDROP } from "./toon-room";
import { NATURE_BACKDROP } from "./nature-book";
import { createBouquetPhysics, playPetalFallSound, preloadFoleyBuffers, type BouquetPhysicsController, type BouquetPhysicsState } from "./bouquet-physics";
import { buildImpressionismStrokes, type ImpressionismStrokesController } from "./impressionism-strokes";
import { burstCounts, burstSpray, easeOutBack as springOut, easeOutCubic, smoother, fitBox, giftBox, heartGeometry, LANDING, OPENING, type Footprint, type GiftBox, type Spray } from "./opening";

/**
 * How far a scene's own ground reaches from its middle (a meadow's grass, a pond and its banks), measured in its own
 * floor plane at full size, so the open field round it can keep clear.
 */
function footprint(group: THREE.Object3D) {
  const skipped: THREE.Object3D[] = [];
  group.traverse(o => { if (o.visible && o.userData?.noFrame) { o.visible = false; skipped.push(o); } });
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group).applyMatrix4(new THREE.Matrix4().copy(group.matrixWorld).invert());
  for (const o of skipped) o.visible = true;
  const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * group.scale.x;
  return Number.isFinite(reach) ? reach : 0;
}

/** The room the snowman takes up on the ground, round where he stands (scene units): his bottom snowball and a little more. */
const SNOWMAN_ROOM = 0.21;
/**
 * Where the snowman stands, on his own at a Christmas present (or the gingerbread house): on the snow beside it, a
 * little in front, on the side away from its light; beside a wrapped box, just past where its sides fall flat as it
 * opens, so he never stands on them. Given from the stage (where a cast stands), with the side the present is on.
 */
function besidePresent(spec: FlowerSpec, scene: THREE.Object3D, stage: THREE.Vector3) {
  const open = scene.userData.open as { reach: number; back: number; lamp: { x: number; z: number; r: number } | null } | undefined;
  const plate = (scene.userData.plate as number | undefined) ?? 1.6;
  if (!open || !wrappedPresents.includes(spec.present ?? "snowflake")) return { x: 0.6, z: 0, gift: -1 };
  const reach = Math.max(open.reach, 0.5) + 0.36;
  for (const angle of [0.62, -0.62, 0.85, -0.85, 1.1, -1.1]) {
    const x = Math.sin(angle) * reach, z = open.back + Math.cos(angle) * reach;
    const lampClear = !open.lamp || Math.hypot(open.lamp.x - x, open.lamp.z - z) > open.lamp.r + 0.32;
    if (lampClear && Math.hypot(x, z) < plate - 0.2) return { x: x - stage.x, z: z - stage.z, gift: x > 0 ? -1 : 1 };
  }
  return { x: 0.98, z: 0, gift: -1 };
}
/** Where cats sit beside the flowers (floor x, z, and their turn toward the middle), and the room each needs. */
const CAT_PLACES: [number, number, number][] = [[-0.84, 0.56, 0.54], [0.84, 0.56, -0.54], [-0.12, 1.32, 0.16]];
const CAT_ROOM = 0.36, CAT_REACH = 0.62;

export type Stage = "hero" | "studio" | "reveal";
/**
 * open(): opens a gift box that's waiting to be opened (as a tap on the scene does). replay(): plays the gift's
 * arrival again, the box and its burst, or just the burst.
 */
export type GiftWorld = {
  setSpec(spec: FlowerSpec): void;
  /** Shows these photos beside the flowers (or none). Changing them plays their arrival again. */
  setCollage(collage: CollageInput | null): void;
  /** Sets the optional carved-bark initials (e.g. "A ♥ S") when the active scene has a carved heart oak tree. */
  setCarvedLabel(label?: string): void;
  /** Keeps the gift framed inside what's left visible when a panel (the note) covers this much of the right side, in px. */
  setInsetRight(px: number): void;
  open(): void; replay(): void; dispose(): void;
  /** Orbits the view by these angles (degrees): yaw around the gift, and tilt (positive looks from higher up). */
  look(yawDeg: number, tiltDeg: number): void;
  /** Zooms by this factor (below 1 moves closer). */
  zoomBy(factor: number): void;
  /** Glides back to the opening view: facing the gift, at eye level, not zoomed. */
  resetView(): void;
  /** Turns an open pop-up book of several rooms to its next room (as tapping it does). */
  turnPage(): void;
  /** Unties a wrapped bouquet's ribbon bow so the wrapper flies away and flowers fall with Rapier3D physics. */
  untieBouquet(): void;
  /** Smoothly flies all fallen flowers, wrapping sheets, and ribbon bow back into a tied bouquet. */
  retieBouquet(): void;
  /** Smoothly returns a held single flower back into its exact bouquet slot (keeping plucked petals). */
  returnBouquetFlower(): void;
  /** Restores all plucked/cut petals across the held flower and bouquet back to full bloom. */
  restoreBouquetPetals(): void;
  /** Renders a still snapshot at `timeSec` after shaders and async models settle and returns a PNG data URL. */
  renderAt?(spec: FlowerSpec, timeSec?: number): Promise<string>;
};
/** The photos to show beside the flowers, and how to arrange them. */
export type CollageInput = { layout: CollageLayout; photos: ShownPhoto[] };

type Air = "dust" | "fireflies" | "hearts" | "confetti" | "motes" | "mist" | "none";
type Atmosphere = {
  key: string; keyI: number; rim: string; rimI: number; sky: string; ground: string; kicker: string;
  exposure: number; env: number; air: Air; airColor: string; speed: number;
};
const atmospheres: Record<Mood, Atmosphere> = {
  tender: { key: "#fff6ee", keyI: 2.6, rim: "#8fb2ff", rimI: 2.4, sky: "#f2f6ff", ground: "#b9c7dc", kicker: "#ffd9e4", exposure: 1.02, env: 0.55, air: "dust", airColor: "#789bd7", speed: 1 },
  apology: { key: "#fff0e4", keyI: 2.1, rim: "#b9c4ff", rimI: 1.6, sky: "#f4f1f6", ground: "#c9c6d6", kicker: "#ffd4c2", exposure: 0.98, env: 0.5, air: "dust", airColor: "#a9afd0", speed: 0.65 },
  longing: { key: "#ffe4d4", keyI: 2.3, rim: "#a9b8ff", rimI: 2.4, sky: "#e3e4ff", ground: "#a7a3c8", kicker: "#ffc7a6", exposure: 1, env: 0.5, air: "motes", airColor: "#ffcf8f", speed: 0.8 },
  // Rose-gold motes, not hearts: the big tumbling hearts only come when the prompt asks for them ("floating hearts"), so
  // an "I love you" occasion never puts hearts in a scene whose words don't have any.
  passion: { key: "#ffe7e2", keyI: 2.8, rim: "#ff8ea8", rimI: 2.6, sky: "#fff0f3", ground: "#d9b3c2", kicker: "#ff9db2", exposure: 1.02, env: 0.55, air: "motes", airColor: "#f39ab0", speed: 1 },
  joy: { key: "#fff8e8", keyI: 3, rim: "#9fd0ff", rimI: 2.4, sky: "#fffaf0", ground: "#d6dcef", kicker: "#ffe6a6", exposure: 1.06, env: 0.6, air: "confetti", airColor: "#ffffff", speed: 1.4 },
  gratitude: { key: "#ffe4ba", keyI: 2.8, rim: "#ffd08a", rimI: 2, sky: "#fff6e6", ground: "#d8c7a8", kicker: "#ffd79e", exposure: 1.03, env: 0.55, air: "motes", airColor: "#e2ae48", speed: 0.9 },
  serene: { key: "#eef7ff", keyI: 2.2, rim: "#9fe0e0", rimI: 2, sky: "#eef8f8", ground: "#b5cfd6", kicker: "#d9f2ff", exposure: 1, env: 0.6, air: "motes", airColor: "#fff4de", speed: 0.55 },
};
// The time of day and the weather repaint the light on top of the feeling.
const skies: Record<Exclude<Sky, "day">, Partial<Atmosphere>> = {
  night: { key: "#a9bcff", keyI: 1.35, rim: "#7f9bff", rimI: 2.3, sky: "#33467a", ground: "#0c1330", kicker: "#ffcf8a", exposure: 0.98, env: 0.62 },
  sunset: { key: "#ffb27a", keyI: 2.7, rim: "#ff8fb0", rimI: 2.4, sky: "#ffd6c0", ground: "#6a5a8a", kicker: "#ffb47a", exposure: 1.02, env: 0.45 },
  dawn: { key: "#ffd9c7", keyI: 2.3, rim: "#a9c4ff", rimI: 2, sky: "#fde8f0", ground: "#b8c0dc", kicker: "#ffd2c0", exposure: 1.02, env: 0.5 },
};
const overcast: Partial<Atmosphere> = { key: "#e6edf7", keyI: 1.7, rimI: 1.6, exposure: 0.97 };
// A Christmas gift at night is lit like a shop window on a winter evening: a warm spotlight on the present, cool
// moonlight round its edges, a warm glow from the front, and enough light all round that every color reads bright
// against the navy night. (The arrangement's glow threshold sits far above lit snow, so only the fairy lights bloom.)
const christmasNight: Partial<Atmosphere> = {
  key: "#fff0dc", keyI: 2.1, rim: "#9db8ff", rimI: 2.6, sky: "#c7d3ff", ground: "#3a4478", kicker: "#ffc98a", exposure: 1.06, env: 0.55,
};

/**
 * Under the sea: the sunlight comes down cool and clear through the water, the water's own blue all round (and the
 * sand's pale glow from below), and nothing drifting in the air but the sea's own specks.
 */
const seaLight: Record<Sky, Partial<Atmosphere>> = {
  day: { key: "#eefcff", keyI: 2.15, rim: "#86e8ff", rimI: 1.5, sky: "#b8eefa", ground: "#6fa8ac", kicker: "#c4f6ff", exposure: 0.98, env: 0.56 },
  dawn: { key: "#fff0ea", keyI: 2.0, rim: "#9ad8ff", rimI: 1.5, sky: "#ecdfe8", ground: "#6f9ea6", kicker: "#ffe2d8", exposure: 0.98, env: 0.54 },
  sunset: { key: "#ffe0bf", keyI: 2.0, rim: "#7fd2f0", rimI: 1.5, sky: "#f2d6c4", ground: "#5a8494", kicker: "#ffd2a8", exposure: 0.98, env: 0.52 },
  night: { key: "#b9ccff", keyI: 1.45, rim: "#7aa2ff", rimI: 1.8, sky: "#4a70a8", ground: "#163654", kicker: "#a8c4ff", exposure: 1.0, env: 0.66 },
};

function atmosphereFor(spec: FlowerSpec): Atmosphere {
  if (spec.setting === "underwater") return { ...atmospheres[spec.mood], ...seaLight[spec.sky], air: "none" };
  if (spec.setting === "portrait") {
    const isCrystal = spec.effects.includes("crystaldew");
    const isPrism = spec.effects.includes("prism");
    return {
      ...atmospheres[spec.mood],
      key: isCrystal ? "#b8dcff" : isPrism ? "#fffaf4" : "#b89eff",
      keyI: isCrystal ? 1.05 : isPrism ? 1.28 : 0.62,
      rim: isCrystal ? "#1c84ff" : isPrism ? "#9ce4ff" : "#804aff",
      rimI: isCrystal ? 2.65 : isPrism ? 1.85 : 1.65,
      sky: isCrystal ? "#0f2248" : "#070910",
      ground: "#010205",
      kicker: isCrystal ? "#3092ff" : "#9c70ff",
      exposure: 0.96,
      env: isCrystal ? 0.42 : 0.18,
      air: "none",
    };
  }
  if (spec.setting === "lanternhill") {
    const isDay = spec.sky === "day";
    const isSunset = spec.sky === "sunset" || spec.sky === "dawn";
    return {
      ...atmospheres[spec.mood],
      key: isDay ? "#fff3de" : isSunset ? "#ffb87a" : "#98b4e8",
      keyI: isDay ? 2.2 : isSunset ? 1.85 : 1.05,
      rim: isDay ? "#b8d6ff" : "#ffc984",
      rimI: isDay ? 1.5 : 1.35,
      sky: isDay ? "#d8ecff" : isSunset ? "#5a4668" : "#243658",
      ground: isDay ? "#4d7838" : isSunset ? "#2a3522" : "#0e1d18",
      kicker: isDay ? "#ffe2b0" : "#ffba64",
      exposure: 0.98,
      env: isDay ? 0.52 : 0.44,
      air: "none",
    };
  }
  // Realistic balanced interior photography light for the enclosed Cozy Paper House (never blown-out in Sunny Day mode!)
  if (spec.setting === "diorama" && spec.diorama === "papercraftCozyHome") {
    if (spec.sky === "night") {
      return { ...atmospheres[spec.mood], ...skies.night, key: "#ffe4be", keyI: 1.45, rim: "#8fa8e6", rimI: 0.9, sky: "#7e6854", ground: "#3b281c", kicker: "#ffbd78", exposure: 0.98, env: 0.38, air: "none" };
    }
    if (spec.sky === "sunset" || spec.sky === "dawn") {
      return { ...atmospheres[spec.mood], ...skies[spec.sky], key: "#ffcf96", keyI: 1.65, rim: "#d49878", rimI: 0.75, sky: "#c49d7a", ground: "#5c412c", kicker: "#ffb474", exposure: 0.94, env: 0.36, air: "none" };
    }
    return { ...atmospheres[spec.mood], key: "#fff2d8", keyI: 1.82, rim: "#a9c4e0", rimI: 0.68, sky: "#d8d0bc", ground: "#6b5039", kicker: "#ffe2b8", exposure: 0.94, env: 0.37, air: "none" };
  }
  // Volumetric Northern Lights aurora atmosphere: deep moody arctic contrast so glowing blooms & grass keep crisp 3D depth!
  if (spec.effects.includes("aurora")) {
    const pal = auroraPaletteFor(spec);
    const aurHex = `#${pal.ambient.getHexString()}`;
    const horHex = `#${pal.horizon.getHexString()}`;
    const snowyAur = spec.weather.includes("snow");
    return {
      ...atmospheres[spec.mood],
      ...skies.night,
      key: mix(snowyAur ? "#dce8fb" : "#cfe8ff", aurHex, snowyAur ? 0.16 : 0.42),
      keyI: spec.fluorescent ? 1.15 : snowyAur ? 1.28 : 1.42,
      rim: snowyAur ? mix("#e2eeff", aurHex, 0.58) : aurHex,
      rimI: spec.fluorescent ? 1.85 : snowyAur ? 1.75 : 2.35,
      sky: mix(snowyAur ? "#3a506e" : "#1c3a4c", horHex, snowyAur ? 0.30 : 0.45),
      ground: mix(snowyAur ? "#182436" : "#051216", horHex, 0.28),
      kicker: aurHex,
      exposure: 0.98,
      env: 0.50,
      air: spec.effects.includes("fireflies") ? "fireflies" : "none",
    };
  }
  const wet = spec.weather.some(w => w !== "mist");
  // The moonlit pond fills its own air: fireflies and gold dust out of the flower, nothing else drifting through.
  return { ...atmospheres[spec.mood], ...(wet && spec.sky === "day" ? overcast : {}), ...(spec.sky !== "day" ? skies[spec.sky] : {}), ...(spec.setting === "christmas" && spec.sky === "night" ? christmasNight : {}), ...(spec.setting === "moonpond" ? { air: "none" as const } : {}) };
}

function satin() {
  return new THREE.MeshPhysicalMaterial({
    color: "#1d3765", roughness: 0.32, sheen: 1, sheenColor: new THREE.Color("#9fb9ee"), sheenRoughness: 0.28,
    clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide,
  });
}

function keepsake(gift: GiftData["gift"]): Arrangement {
  const group = new THREE.Group();
  const ribbon = satin();
  if (gift === "surprise") {
    const card = new THREE.MeshPhysicalMaterial({ color: "#dbe6f5", roughness: 0.55, sheen: 0.4 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.55, 1.65), card); box.position.y = -0.9; group.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.27, 1.8), card); lid.position.y = 0.02; group.add(lid);
    for (const axis of [0, 1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(axis ? 0.29 : 1.94, 1.58, axis ? 1.69 : 0.29), ribbon); a.position.y = -0.89; group.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(axis ? 0.3 : 2.08, 0.29, axis ? 1.83 : 0.3), ribbon); b.position.y = 0.02; group.add(b);
    }
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.1, 16, 40), ribbon);
      loop.position.set(side * 0.29, 0.37, 0); loop.scale.set(1, 0.7, 1); loop.rotation.y = side * 0.35; group.add(loop);
    }
    group.rotation.set(0.15, -0.5, 0);
  } else {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.48 : 1.05;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const gold = new THREE.MeshPhysicalMaterial({ color: "#e6c27a", metalness: 1, roughness: 0.22, clearcoat: 0.6 });
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 4 }), gold);
    star.position.set(0, -0.5, -0.12); group.add(star);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.016, 8, 120), gold);
    orbit.position.y = -0.5; orbit.rotation.set(0.75, 0.25, 0); group.add(orbit);
  }
  group.traverse(o => { o.castShadow = true; });
  return { group, base: -1.7, floats: true, pedestal: true, view: { above: 1.6, distance: 8.2, elevation: 1, radius: 1.3 }, blooms: [], accent: { base: "#ffffff", body: "#ec9fb1", edge: "#f8cdd6", vein: "#cf768f", sheen: "#ffe1ea" }, spots: [], top: new THREE.Vector3(0, 0.6, 0) };
}

/**
 * Floating hearts: real 3D hearts in the scene (they keep their place when the view turns, and show their sides as
 * they tumble), all drawn in one call, no shadows, nothing allocated per frame.
 */
function makeHearts(color: string, hero: boolean) {
  const count = hero ? 16 : 10;
  const rnd = random(77), seeds = Array.from({ length: count }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]);
  const geometry = heartGeometry();
  // The plain standard material the rest of the scene already uses: no extra shader to build, cheap per pixel.
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.38, emissive: new THREE.Color(color), emissiveIntensity: 0.2 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false; // they move every frame
  mesh.userData.noAO = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), scale = new THREE.Vector3();
  return {
    points: mesh as THREE.Object3D,
    update(t: number) {
      seeds.forEach(([a, b, c, d, size], i) => {
        // Rising slowly around the flowers (never through the middle), swaying, turning to show their sides.
        const k = (b + t * 0.045) % 1, side = i % 2 ? 1 : -1;
        p.set(side * (1.2 + a * 1.4) + Math.sin(t * 0.7 + d * 9) * 0.15, -2.3 + k * 4.6, (c - 0.5) * 2);
        e.set(Math.sin(t * 0.6 + d * 7) * 0.35, Math.sin(t * 0.5 + d * 5) * 1.1, Math.sin(t * 0.8 + d * 3) * 0.2);
        // Each one swells in at the bottom and fades out by shrinking at the top, so none pops.
        const life = Math.min(1, k * 6, (1 - k) * 6);
        scale.setScalar((0.75 + size * 0.6) * life);
        mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}

/**
 * Fireflies: green-gold sparks in soft halos, each drifting on its own slow path and flashing on its own rhythm (a
 * quick glow, a slow fade, then dark for a while), as real ones do, never all in step and never mistaken for stars.
 */
function makeFireflies(hero: boolean) {
  // A few of them drift close past the camera, big and out of focus: they give the night its depth.
  const count = hero ? 30 : 22, near = 3, total = count + near;
  const rnd = random(31), seeds = Array.from({ length: total }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]);
  const positions = new Float32Array(total * 3), colors = new Float32Array(total * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setDrawRange(0, count);
  const nearGeometry = new THREE.BufferGeometry();
  nearGeometry.setAttribute("position", new THREE.BufferAttribute(positions.subarray(count * 3), 3));
  nearGeometry.setAttribute("color", new THREE.BufferAttribute(colors.subarray(count * 3), 3));
  const sprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const layer = (geo: THREE.BufferGeometry, size: number, tint: string, strength: number, opacity: number) => {
    const material = new THREE.PointsMaterial({ map: sprite, size, transparent: true, opacity, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending });
    material.color.set(tint).multiplyScalar(strength); // above 1, so the core itself blooms (and glints at its brightest)
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false; points.userData.noAO = true;
    return points;
  };
  // Each firefly is three lights in one: a wide, faint green aura on the night air, a yellow-green glow, and a small
  // hot core, nearly white, that flares at the top of its flash.
  const aura = layer(geometry, 1.15, "#8fe84e", 1, 0.3), glow = layer(geometry, 0.42, "#d6ff6a", 1.5, 0.85), core = layer(geometry, 0.09, "#fffbd6", 6, 1);
  const bokeh = layer(nearGeometry, 1.1, "#d8ff7a", 1, 0.4);
  const group = new THREE.Group();
  group.add(aura, glow, core, bokeh);
  // Not all one color: some lean yellow-gold, some green, as real ones do.
  const tints = seeds.map(([, , , , e]) => new THREE.Color("#c8ff5a").lerp(new THREE.Color("#ffe27a"), e));
  return {
    points: group as THREE.Object3D,
    update(t: number) {
      seeds.forEach(([a, b, c, d, e], i) => {
        const side = i % 2 ? 1 : -1, ph = d * 20;
        let x: number, y: number, z: number;
        if (i < count) {
          // Out to the sides and behind the flowers, wandering on three unrelated slow waves.
          x = side * (0.9 + a * 2.2) + Math.sin(t * 0.23 + ph) * 0.45;
          y = -2.1 + b * 3.6 + Math.sin(t * 0.31 + ph * 1.7) * 0.3;
          z = -1.6 + c * 2.6 + Math.cos(t * 0.19 + ph * 0.6) * 0.35;
        } else {
          // The near ones keep to the edges of the picture, well clear of the gift.
          x = side * (1.3 + a * 0.6) + Math.sin(t * 0.17 + ph) * 0.25;
          y = -1.2 + b * 2.4 + Math.sin(t * 0.23 + ph) * 0.25;
          z = 2.6 + c * 0.8;
        }
        positions.set([x, y, z], i * 3);
        // A quick glow, a slow fade, then dark for a while, each on its own rhythm.
        const period = 2.6 + e * 3, k = ((t + d * period) % period) / period;
        const flash = k < 0.1 ? k / 0.1 : k < 0.45 ? 1 - (k - 0.1) / 0.35 : 0;
        const light = 0.18 + 0.82 * flash * flash, tint = tints[i];
        colors.set([tint.r * light, tint.g * light, tint.b * light], i * 3);
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      nearGeometry.attributes.position.needsUpdate = true;
      nearGeometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      geometry.dispose(); nearGeometry.dispose(); sprite.dispose();
      for (const p of [aura, glow, core, bokeh]) p.material.dispose();
    },
  };
}

/** Floating particles that carry the mood: hearts for passion, confetti for joy, golden motes for gratitude… */
function makeAir(air: Air, color: string, hero: boolean) {
  if (air === "none") return { points: new THREE.Group() as THREE.Object3D, update() {}, dispose() {} };
  if (air === "hearts") return makeHearts(color, hero);
  if (air === "fireflies") return makeFireflies(hero);
  // Gentle floating air motes (never huge floor-clipping white squares that wash out the flowers or characters).
  const count = air === "mist" ? (hero ? 42 : 24) : hero ? 70 : 36;
  const rnd = random(air.length * 13), seeds = Array.from({ length: count }, () => [rnd(), rnd(), rnd(), rnd()]);
  const positions = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  if (air === "confetti") {
    const palette = ["#f4a6b8", "#f6cf3a", "#8fb2ff", "#c0a1d4", "#7fd1b9"].map(c => new THREE.Color(c));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(seeds.flatMap((_, i) => palette[i % palette.length].toArray()), 3));
  }
  const sprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const material = new THREE.PointsMaterial({
    map: sprite, transparent: true, depthWrite: false, vertexColors: air === "confetti",
    color: air === "confetti" ? "#ffffff" : color,
    size: { dust: 0.06, fireflies: 0.11, hearts: 0.38, confetti: 0.07, motes: 0.055, mist: 0.09 }[air],
    opacity: { dust: 0.68, fireflies: 0.95, hearts: 0.95, confetti: 0.9, motes: 0.78, mist: 0.32 }[air],
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // particles move every frame
  return {
    points: points as THREE.Object3D,
    update(t: number) {
      seeds.forEach(([a, b, c, d], i) => {
        const x0 = (a - 0.5) * 6, z0 = (c - 0.5) * 3, ph = d * 10;
        let x = x0, y = 0, z = z0;
        if (air === "dust") { y = -2.6 + ((b + t * 0.012) % 1) * 4.8; x += Math.sin(t * 0.2 + ph) * 0.1; }
        else if (air === "confetti") { y = 2.3 - ((b + t * 0.09) % 1) * 4.9; x += Math.sin(t * 1.3 + ph * 5) * 0.25; }
        else if (air === "motes") { x += Math.sin(t * 0.15 + ph) * 0.3; y = -1.6 + b * 3.8 + Math.sin(t * 0.2 + ph * 2) * 0.2; }
        else { x = ((x0 + t * 0.08 + 3) % 6) - 3; y = -1.2 + b * 3.2 + Math.sin(t * 0.35 + ph) * 0.16; z = -0.8 - c * 2.2; }
        positions.set([x, y, z], i * 3);
      });
      geometry.attributes.position.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); sprite.dispose(); },
  };
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const VIEW_LABEL = "3D view of the gift. Drag to look around it, pinch or scroll to zoom. Keyboard: arrow keys look around, plus and minus zoom, 0 resets the view, Enter opens a waiting gift.";

/**
 * The box's paper and ribbon: as said for the box ("a red gift box"), else as the prompt dresses the bouquet, else the
 * scene's own color with a deeper ribbon. A box given only its paper gets a gold ribbon, or an ivory one on gold or
 * silver paper (or anything close to gold), so the ribbon always shows.
 */
function boxLook(spec: FlowerSpec) {
  if (spec.box) {
    const { paper, ribbon } = spec.box;
    const c = new THREE.Color(paper.hex), gold = new THREE.Color("#c9a24a");
    const goldish = paper.metallic || Math.hypot(c.r - gold.r, c.g - gold.g, c.b - gold.b) < 0.25;
    const tie = ribbon ?? spec.ribbon ?? (goldish ? { hex: "#f6f1e7", metallic: false } : { hex: "#c9a24a", metallic: true });
    return { paper: paper.hex, ribbon: tie.hex, metallicPaper: paper.metallic, metallicRibbon: tie.metallic };
  }
  const theme = themeColor(spec);
  return {
    paper: spec.wrap?.hex ?? (theme ? mix(toneFor(theme, "soft", "rose").body, "#ffffff", 0.2) : "#f4d3dc"),
    ribbon: spec.ribbon?.hex ?? (theme ? toneFor(theme, "deep", "rose").body : "#c9a24a"),
    metallicPaper: spec.wrap?.metallic ?? false,
    metallicRibbon: spec.ribbon?.metallic ?? !theme,
  };
}

/** The flowers' own colors, for the petals that burst out: a couple of shades of each flower. */
function petalColors(spec: FlowerSpec) {
  return spec.flowers.flatMap((f, i) => [0, 1].map(k => toneFor(colorFor(spec, f.kind, i + k, f), spec.shade, f.kind).body));
}

export function createGiftWorld(host: HTMLElement, options: {
  gift: GiftData["gift"]; spec: FlowerSpec; stage: Stage; motion: boolean;
  /** How a gift box opens: when tapped (or by itself after a while), or by itself right after it lands. */
  opening?: "tap" | "auto";
  /** Told once a gift box starts to open. */
  onOpened?: () => void;
  /** Photos shown beside the flowers. */
  collage?: CollageInput | null;
  /** Told which photo was tapped. */
  onPhoto?: (index: number) => void;
  /** Told once the first picture is on screen (its shaders compiled), so a loading message can stay up until then. */
  onShown?: () => void;
  /** Told whenever the scene pauses to build & precompile a newly selected prompt (true = show loading veil, false = ready at 60 FPS). */
  onSwitching?: (switching: boolean) => void;
  /** A pop-up book of more than one room, once open: how many rooms and which faces the viewer (null: none showing). */
  onPages?: (pages: { count: number; at: number } | null) => void;
  /** Interactive ribbon-untie physics state for wrapped bouquets (null when current scene is not a wrapped bouquet). */
  onBouquetState?: (state: BouquetPhysicsState | null) => void;
  /** True while the user has plucked and is holding a single flower in front of the bouquet. */
  onHoldingFlower?: (holding: boolean) => void;
  /** True whenever any flower in the bouquet (held or returned) has plucked/missing petals. */
  onPluckedPetals?: (hasPlucked: boolean) => void;
}): GiftWorld {
  const { stage, motion, gift } = options;
  const hero = stage === "hero";
  const reveal = stage === "reveal";
  // No anti-aliasing on the canvas itself: every frame is drawn into the effects buffer.
  // Opaque swapchain (`alpha: false`) prevents mobile compositors (Android/Samsung Chrome) from ever flashing
  // the white webpage background through during scroll, fold/unfold, or WebGL buffer swaps.
  // Resilient WebGLRenderer fallback chain so phones / integrated GPUs / battery-saver modes recover cleanly
  // instead of crashing into "still mode".
  const createResilientRenderer = (): THREE.WebGLRenderer => {
    const attempts: THREE.WebGLRendererParameters[] = [
      { antialias: false, alpha: false, powerPreference: (hero || reveal) ? "high-performance" : "default" },
      { antialias: false, alpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: false },
      { antialias: false, alpha: false, failIfMajorPerformanceCaveat: false },
    ];
    let lastErr: unknown;
    for (const opts of attempts) {
      try {
        const r = new THREE.WebGLRenderer(opts);
        if (r.getContext()) return r;
        r.dispose();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("WebGL context unavailable");
  };
  const renderer = createResilientRenderer();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor("#161d2e", 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Smart on-demand / throttled shadow updates: eliminates 50–85% redundant shadow-map GPU passes per second with ZERO visual loss!
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  host.appendChild(canvas);
  if (motion) preloadFoleyBuffers();

  const scene = new THREE.Scene();
  // The light all round: captured from the scene's own sky, ground and sun whenever the scene changes (see show()).
  const skyLight = createSkyLight(renderer);

  const baseFov = hero ? 27 : reveal ? 26 : 30;
  // Near = 0.25 gives 2.5x better 24-bit depth-buffer precision across the whole scene, preventing petal/ribbon/ground z-fighting!
  const camera = new THREE.PerspectiveCamera(baseFov, 1, 0.25, 140);
  // Frame state lives up here so render(), resize() and show() can never run before it exists.
  let visible = true, width = 0, height = 0, clock = 0, last = 0, quality = 3;
  // Adaptive resolution scale (1.0 -> 0.82 -> 0.68) keeps frame rates buttery on hot laptops & 4K screens with ZERO flicker!
  let resScale = 1.0;
  const slowFrames = { sum: 0, count: 0, fastCount: 0 };

  // The world around the subject: sky, haze and ground, so the scene sits somewhere real.
  const sky = createSky();
  scene.add(sky.mesh);
  scene.fog = new THREE.Fog("#eaf1fb", 11, 30);
  const groundNoise = paint(256, (g, size) => {
    const rnd = random(88);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 5000; i++) { g.fillStyle = rnd() > 0.5 ? "#00000012" : "#ffffff20"; g.fillRect(rnd() * size, rnd() * size, 2, 2 + rnd() * 3); }
  });
  groundNoise.wrapS = groundNoise.wrapT = THREE.RepeatWrapping; groundNoise.repeat.set(30, 30);
  // (Outdoors the land is patched, lusher and drier across it; indoors, and in the studio, the floor stays plain.)
  const patchy = { value: 0 };
  const groundMaterial = groundSkin(new THREE.MeshStandardMaterial({ color: "#dfe6f1", roughness: 0.95 }), patchy);
  const groundTarget = new THREE.Color("#dfe6f1"), fogTarget = new THREE.Color("#eaf1fb");
  // Device-adaptive GPU hardware profile (`ultra` | `high` | `balanced` | `lite`) + async WebGPU compute probe.
  const gpuProfile = detectDeviceGpuProfile(renderer, stage);
  const coarse = gpuProfile.lite;
  canvas.dataset.gpuTier = gpuProfile.tier;
  canvas.dataset.gpuMode = gpuProfile.backendMode;
  canvas.dataset.gpuName = gpuProfile.gpuName;
  let worldDisposed = false;
  probeWebGPUComputeDevice().then(device => {
    if (worldDisposed || !device) return;
    gpuProfile.webgpuComputeReady = true;
    gpuProfile.backendMode = "webgpu-compute+webgl2";
    canvas.dataset.gpuMode = gpuProfile.backendMode;
  }).catch(() => { /* WebGL2 adaptive mode stays active cleanly */ });
  // Smart pixel budget cap tuned per GPU tier: keeps 1080p/1440p/4K laptops & phones tack-sharp while preventing GPU thermal throttling!
  const MAX_PIXELS = gpuProfile.maxPixels;
  const targetPixelRatio = (w: number, h: number) => {
    const baseCap = Math.min(window.devicePixelRatio, gpuProfile.maxDpr);
    const budgetDpr = w > 0 && h > 0 ? Math.sqrt(MAX_PIXELS / (w * h)) : baseCap;
    // Stay >= 1.0 DPR normally for razor-sharp photos & petals; only allow dropping to 0.82 if thermal watchdog actively throttles!
    const minDpr = resScale < 0.85 ? 0.82 : 1.0;
    return Math.max(minDpr, Math.min(baseCap, budgetDpr) * resScale);
  };
  let pixelRatio = Math.min(window.devicePixelRatio, gpuProfile.maxDpr);
  let sceneHeavy = false;
  let shadowTick = 0;
  const isHeavyStackedScene = (s: FlowerSpec) => {
    // When user explicitly forced High Quality, never downgrade heavy scenes automatically!
    if (gpuProfile.forced && gpuProfile.preset === "high") return false;
    let w = 0;
    if (s.heroTree) w += 2;
    if (s.effects.includes("aurora")) w += 2;
    if (s.effects.includes("shootingstars") || s.effects.includes("fireworks")) w += 1;
    if (s.fog || s.weather.includes("mist")) w += 2;
    if (s.setting === "meadow" || s.setting === "diorama" || s.setting === "holidaytree") w += 1;
    if (s.creatures.length > 0) w += 1;
    if (s.weather.includes("snow") || s.weather.includes("rain")) w += 1;
    return w >= 4;
  };
  const stageDistance = hero ? 1.28 : reveal ? 0.9 : 1, stageElevation = hero ? 1.25 : 1;
  const floor = hero ? -2.5 : -2.35;

  const hemi = new THREE.HemisphereLight("#f2f6ff", "#b9c7dc", 0.7);
  const key = new THREE.DirectionalLight("#fff6ee", 2.6);
  key.position.set(3.5, 6, 5);
  // Where the key light sits before the scene is turned; it turns with the sky so light and sun always agree.
  const keyBase = key.position.clone();
  key.castShadow = true;
  key.shadow.mapSize.set(gpuProfile.shadowMapSize, gpuProfile.shadowMapSize);
  key.shadow.camera.left = key.shadow.camera.bottom = -3.2;
  key.shadow.camera.right = key.shadow.camera.top = 3.2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.038; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight("#8fb2ff", 2.4);
  rim.position.set(-5, 3, -4);
  const kicker = new THREE.PointLight("#ffd9e4", 6, 9, 2);
  kicker.position.set(-2.5, 0.8, 3);
  scene.add(hemi, key, rim, kicker);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(45, 72).rotateX(-Math.PI / 2), groundMaterial);
  ground.position.y = floor - 0.002; ground.receiveShadow = true; ground.userData.quietInk = true;
  scene.add(ground);
  // Transparent shadow-catcher floor for Van Gogh gallery vignette: writes real 3D cast shadows without touching depth!
  const vanGoghShadowMat = new THREE.ShadowMaterial({ color: "#3d2608", opacity: 0.44, depthWrite: false });
  const vanGoghShadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), vanGoghShadowMat);
  vanGoghShadowFloor.position.y = floor + 0.002; vanGoghShadowFloor.receiveShadow = true; vanGoghShadowFloor.visible = false; vanGoghShadowFloor.userData.quietInk = true;
  scene.add(vanGoghShadowFloor);
  // A photo studio (a bouquet stood against a plain wall): the floor sweeps up in a soft curve into the wall behind it,
  // one seamless sheet in the floor's own color, catching the bouquet's shadow. It stays put while the gift turns, as
  // a florist's turntable does, and the key light stays with it.
  const studioSet = new THREE.Mesh(studioSweep(), groundMaterial);
  studioSet.position.y = floor; studioSet.receiveShadow = true; studioSet.visible = false; studioSet.userData.quietInk = true;
  scene.add(studioSet);
  // A studio's soft front fill, from just above the camera: paper cones lean their faces down and away from the key, and
  // a photographer lights them from the front, so cream paper reads cream rather than grey.
  const fill = new THREE.DirectionalLight("#fff8f2", 0.95);
  fill.position.set(0.8, 2.6, 8); fill.visible = false;
  scene.add(fill);
  // A real place the flowers are set down in (a table and its room, a picnic blanket, the beach…): turns with the scene.
  const placeGroup = new THREE.Group();
  placeGroup.position.y = floor;
  scene.add(placeGroup);
  let carvedLabel = "";
  const applyCarvedLabel = () => {
    const heroOak = current?.group?.userData?.heroOak as { setCarvedText?: (text: string) => void } | undefined;
    if (heroOak?.setCarvedText && !latest.heroTree?.carvedText && carvedLabel) {
      heroOak.setCarvedText(carvedLabel);
    }
  };
  let placeUpdate: ((t: number) => void) | undefined;
  let placeSetSun: ((dir: THREE.Vector3, col: THREE.Color) => void) | undefined;
  let placeDispose: (() => void) | undefined;
  let auroraLayer: AuroraSkyLayer | null = null;
  let activeFireworks: FireworksLayer | null = null;
  let activeSparkler: SparklerLayer | null = null;
  let bouquetPhysics: BouquetPhysicsController | null = null;
  let impressionismStrokes: ImpressionismStrokesController | null = null;
  let heldDofBlend = 0;
  let heldDofFocus = 6;
  const liveSunDir = new THREE.Vector3();
  let indoor = false;
  let placeGroundDrop = 0;
  let collageFloorDrop = 0;
  /** How far the key light turns with the scene: all the way outdoors, not at all in the studio. */
  const keyTurn = (y: number) => (studioSet.visible ? 0 : y);
  const finish = createFinish(renderer, scene, camera, {
    ao: gpuProfile.aoEnabled,
    pixelRatio,
    lite: gpuProfile.lite,
    msaaSamples: gpuProfile.msaaSamples,
    aoSamples: gpuProfile.aoSamples,
  });

  const kit: Kit = createKit();
  /** Ground a photo's stake may be planted in: lawn, soil, grass, snow (and the stone pedestal's top). */
  const isGround = (mesh: THREE.Mesh) => {
    if (mesh.material === kit.ground || mesh.material === kit.earth || mesh.material === kit.blade) return true;
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (o.userData.ground || o === pedestal) return true;
    return false;
  };

  // Staging: a stone pedestal and a soft contact shadow under anything that floats.
  const pedestal = new THREE.Group();
  if (hero) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.2, 96), kit.marble);
    top.position.y = floor - 0.1; top.receiveShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.56, 0.14, 96), kit.marble);
    base.position.y = floor - 0.27; base.receiveShadow = true;
    // Mesh toon leaves the stone unlined: it sits flush with the floor, where an outline would only flicker.
    top.userData.quietInk = base.userData.quietInk = true;
    pedestal.add(top, base);
  }
  scene.add(pedestal);
  const shadowDisc = softDisc("rgba(18,34,64,0.55)", "rgba(18,34,64,0)");
  const contactMaterial = new THREE.MeshBasicMaterial({ map: shadowDisc, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), contactMaterial);
  contact.rotation.x = -Math.PI / 2; contact.position.y = floor + 0.008;
  scene.add(contact);

  const pivot = new THREE.Group();
  scene.add(pivot);
  const holder = new THREE.Group();
  pivot.add(holder);
  // Companions that live beside a floating arrangement: on the floor, or flying around it. Fliers turn with the
  // arrangement (they live in the same pivot), so a path that clears the flowers keeps clearing them.
  const floorGroup = new THREE.Group(), companions = new THREE.Group(), weatherGroup = new THREE.Group();
  floorGroup.position.y = floor;
  scene.add(floorGroup, weatherGroup); pivot.add(companions);
  // The pop-up book's other rooms, round its spine (room 0 is the scene itself): in each, one part of the scene on its own.
  const sectionGroup = new THREE.Group();
  sectionGroup.position.y = floor;
  scene.add(sectionGroup);
  /** What grows up in each room (index = room; its full size in userData.size), and a copy borrowing the flowers' own parts. */
  let sections: THREE.Object3D[] = [], borrowed: THREE.Object3D | null = null;
  /** Which room of the book faces the viewer: it turns from room `from` to room `to` (counted on round), from `since`. */
  const page = { from: 0, to: 0, since: -Infinity, length: 1 };
  let layers: Layer[] = [], critters: Critter[] = [];
  let asyncLoads: Promise<void>[] = [];
  let bulbaShadersWarm = false;
  const trackLoad = () => {
    let resolve!: () => void;
    const p = new Promise<void>(r => { resolve = r; });
    asyncLoads.push(p);
    return resolve;
  };
  /**
   * What the viewer can tap: the cats, the blocky people, WALL-E, EVE and the snowman. `object` is where it stands (as
   * it walks about), `height` its height in its own units (times its scale in the world), `critter` its own reaction.
   */
  let pokeables: { object: THREE.Object3D; height: number; critter?: Critter }[] = [];
  /** Hearts waiting to float up from what was tapped (as a kiss leaves the hand), and flowers swaying from a tap. */
  let pokeHearts: { at: number; object: THREE.Object3D; height: number }[] = [];
  let wobbles: { o: THREE.Object3D; base: number; at: number }[] = [];
  let lovers: { object: THREE.Object3D; height: number; next: number }[] = [];

  // Falling petals, only when the description asks for them ("falling petals", "petal rain"...). They belong to the
  // scene on the floor (so they turn with it when dragged), flutter down around the subject, land and lie on the
  // ground for a moment, fade away, and fall again from above.
  // A loose petal: gently cupped, edges barely curled, so it lies on the ground like a real fallen petal. It runs along
  // +y from its base, its bulge facing +z.
  const loose = petalGeometry({ width: 0.3, length: 0.34, cup: 0.75, curl: 0.02, reflex: 0.03, roll: 0.08, seed: 2, shade: 1 });
  const rndDrift = random(9);
  // Their own group, on the floor and turning with the scene (not inside floorGroup, which is cleared on every rebuild).
  const petalGroup = new THREE.Group();
  petalGroup.position.y = floor;
  scene.add(petalGroup);
  type Petal = {
    mesh: THREE.Mesh; material: THREE.Material | null; x: number; y: number; z: number; fall: number; sway: number; age: number;
    from: THREE.Quaternion; axis: THREE.Vector3; rate: number; turned: number; rest: THREE.Quaternion; resting: number; born: number;
  };
  const petalArea = { top: 3, radius: 1.4, ground: 0.004, scale: 1 };
  const drifting: Petal[] = Array.from({ length: 12 }, () => {
    const mesh = new THREE.Mesh(loose, kit.floret);
    // No shadow (a shadow can't fade with the petal, so it would pop in and out), and left out of the ambient-occlusion
    // pass, which would treat a fading petal as solid and leave a smudge that pops.
    mesh.castShadow = false; mesh.visible = false; mesh.userData.noAO = true; petalGroup.add(mesh);
    return {
      mesh, material: null, x: 0, y: 0, z: 0, fall: 0, sway: 0, age: 0,
      from: new THREE.Quaternion(), axis: new THREE.Vector3(0, 1, 0), rate: 0, turned: 0, rest: new THREE.Quaternion(), resting: -1, born: 0,
    };
  });
  const tumble = new THREE.Quaternion(), turn = new THREE.Quaternion();
  /**
   * Starts a petal falling from above (or, the first time, from anywhere on the way down so they don't fall as one).
   * Petals fall in a ring around the subject, never over it and never on the side facing the camera, so none drifts
   * up close to the viewer.
   */
  let petalsAvoidLeft = false; // photos stand on the left: petals fall on the other sides
  const dropPetal = (p: Petal, anywhere: boolean) => {
    // The camera's direction in the petals' own (turning) space, and an angle at least ~55° away from it.
    const toCamera = petalGroup.rotation.y + Math.PI / 2; // local (cos a, sin a) that the turn carries onto +z
    const pick = () => toCamera + (rndDrift() > 0.5 ? 1 : -1) * (0.95 + rndDrift() * (Math.PI - 0.95));
    let a = pick();
    // With photos standing on the left (local −x), petals fall on the other sides, never into the photos.
    for (let k = 0; petalsAvoidLeft && Math.cos(a) < -0.2 && k < 12; k++) a = pick();
    const r = petalArea.radius * (1.05 + rndDrift() * 0.5); // a ring out beyond the subject, never on top of it
    p.x = Math.cos(a) * r; p.z = Math.sin(a) * r;
    p.mesh.scale.setScalar(petalArea.scale);
    p.y = anywhere ? petalArea.ground + 0.4 + rndDrift() * (petalArea.top - petalArea.ground) : petalArea.top + rndDrift() * 0.5;
    p.fall = 0.18 + rndDrift() * 0.12; p.sway = 0.05 + rndDrift() * 0.08; p.age = rndDrift() * 10;
    // A slow tumble about a random axis.
    p.from.setFromEuler(new THREE.Euler(rndDrift() * 6, rndDrift() * 6, rndDrift() * 6));
    p.axis.set(rndDrift() - 0.5, rndDrift() - 0.5, rndDrift() - 0.5).normalize();
    p.rate = 0.7 + rndDrift() * 0.8; p.turned = 0;
    // How it will lie once it lands: flat on the ground, turned any way, with a slight curl.
    p.rest.setFromEuler(new THREE.Euler(-Math.PI / 2 + (rndDrift() - 0.5) * 0.08, rndDrift() * Math.PI * 2, (rndDrift() - 0.5) * 0.08, "YXZ"));
    p.resting = -1;
    // Moved to its new spot right away and fully clear: it fades in as it starts to fall, so it never pops into view,
    // and never shows for a frame where it last lay.
    p.born = 0;
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.quaternion.copy(p.from);
    if (p.material) { const m = p.material as THREE.MeshPhysicalMaterial; m.opacity = 0; m.depthWrite = true; }
  };
  /**
   * One petal's step: tumbling down with a gentle sway. In the last stretch above the ground the tumble slows to a stop
   * and the petal eases into its resting pose along the shortest turn, so it glides down flat instead of spinning.
   * On the ground it rests, fades, and falls again.
   */
  const stepPetal = (p: Petal, step: number) => {
    const material = p.material as THREE.MeshPhysicalMaterial | null;
    if (p.resting < 0) {
      p.age += step;
      p.born += step;
      if (material) material.opacity = THREE.MathUtils.smoothstep(p.born, 0, 1);
      p.y -= p.fall * step;
      // Resting a hair above the ground (its curled edges clear the sand), so the two surfaces never fight and flicker.
      const floorAt = petalArea.ground + 0.03 * p.mesh.scale.x;
      const near = THREE.MathUtils.clamp((p.y - floorAt) / 0.45, 0, 1); // 1 high up, 0 at the ground
      p.mesh.position.set(p.x + Math.sin(p.age * 1.3) * p.sway * near, Math.max(p.y, floorAt), p.z + Math.cos(p.age * 0.9) * p.sway * 0.7 * near);
      p.turned += p.rate * step * near; // the tumble slows as it nears the ground
      tumble.copy(p.from).multiply(turn.setFromAxisAngle(p.axis, p.turned));
      const settle = 1 - near;
      p.mesh.quaternion.slerpQuaternions(tumble, p.rest, settle * settle * (3 - 2 * settle));
      if (p.y <= floorAt) {
        p.resting = 0; p.mesh.quaternion.copy(p.rest);
        // Fading, it no longer writes depth, so it blends cleanly with the sand beneath.
        if (p.material) p.material.depthWrite = false;
      }
      return;
    }
    // On the ground: lie still for two seconds, then fade over about a second, then fall again.
    p.resting += step;
    if (material) material.opacity = 1 - THREE.MathUtils.smoothstep(p.resting, 2, 3);
    if (p.resting > 3) dropPetal(p, false);
  };

  let current: Arrangement | null = null, specKey = "", pending: FlowerSpec | null = null, lookSet = false, holderY = 0, measuredTop = 0;
  /**
   * Mesh toon: 1 while the scene is drawn inked and cel-shaded. New things that arrive later (models that finish
   * loading, petals given their own fading copy) are patched by a sweep every few frames.
   */
  let toon = 0, toonSweepIn = 0, wash = 0, painted = false, field = false;
  let vanGoghActive = false, vanGoghVignette = false;
  const vgCanvasCol = new THREE.Color("#e4c268");
  const vgWallCol = new THREE.Color("#f3e89a");
  const vgTableCol = new THREE.Color("#bd8d2c");
  const vgLineCol = new THREE.Color("#4a6ca8");
  const vgOrbCol = new THREE.Color("#f5a623");
  const vanGoghPaletteFor = (spec: FlowerSpec) => {
    if (spec.sky === "night") {
      return { canvas: "#1b2b4a", wall: "#243c6e", table: "#162440", line: "#e8be4a", orb: "#f7d45c", shadow: "#081024" };
    }
    const primary = colorFor(spec, spec.kinds[0], 0, spec.flowers[0]);
    switch (primary) {
      case "yellow": return { canvas: "#e4c268", wall: "#f3e89a", table: "#bd8d2c", line: "#4a6ca8", orb: "#f5a623", shadow: "#4a2e08" };
      case "pink": return { canvas: "#e6cfc5", wall: "#f6eae2", table: "#c2927c", line: "#4b6ea6", orb: "#f5a864", shadow: "#4d2a20" };
      case "red": return { canvas: "#e2c89c", wall: "#f4e6c6", table: "#b8824c", line: "#3e629c", orb: "#f49d2a", shadow: "#4a2514" };
      case "blue": return { canvas: "#d8dec8", wall: "#ecf0d8", table: "#b8a068", line: "#355c9e", orb: "#f6b834", shadow: "#333822" };
      case "lavender": return { canvas: "#e2d6b8", wall: "#f2ebd0", table: "#b89658", line: "#4e68a6", orb: "#f5b038", shadow: "#3d2f18" };
      case "orange": return { canvas: "#dce0cc", wall: "#eef0dc", table: "#b58b52", line: "#3b65a3", orb: "#f49428", shadow: "#422c14" };
      case "white": return { canvas: "#cad8d4", wall: "#dfebe6", table: "#9aa88c", line: "#3c5f96", orb: "#f5be3e", shadow: "#2a3832" };
      default: return { canvas: "#e4c268", wall: "#f3e89a", table: "#bd8d2c", line: "#4a6ca8", orb: "#f5a623", shadow: "#4a2e08" };
    }
  };
  let artMode: ArtMode = "none", brokenGlass = false;
  let spectrumMode: SpectrumMode | undefined;
  let spectrumSoloSlice = -1;
  const isQuadrantSuite = (m?: SpectrumMode) => m === "futuristic" || m === "byobu" || m === "comic" || m === "girly" || m === "chaotic";
  const onSpectrumKey = (e: KeyboardEvent) => {
    if (!isQuadrantSuite(spectrumMode)) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable) return;
    const k = e.key.toLowerCase();
    if (k === "1" || k === "2" || k === "3" || k === "4") {
      const idx = Number(k) - 1;
      spectrumSoloSlice = spectrumSoloSlice === idx ? -1 : idx;
    } else if (k === "0" || k === " " || k === "escape") {
      spectrumSoloSlice = -1;
    }
  };
  window.addEventListener("keydown", onSpectrumKey);
  const onSnapshot = (ev: Event) => {
    if (!hero && !reveal) return;
    if (!visible || width < 32 || height < 32) return;
    try {
      renderer.shadowMap.needsUpdate = true;
      render();
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(canvas, 0, 0);
      const title = (ev as CustomEvent<{ title?: string }>).detail?.title?.trim() || "";
      const pad = Math.round(out.width * 0.028);
      const brandSize = Math.max(18, Math.round(out.width * 0.024));
      ctx.save();
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.shadowColor = "rgba(8, 12, 26, 0.58)";
      ctx.shadowBlur = Math.max(8, brandSize * 0.45);
      ctx.fillStyle = "rgba(255, 252, 246, 0.92)";
      ctx.font = `italic 500 ${brandSize}px Georgia, "Times New Roman", serif`;
      ctx.fillText("aphrodite.", out.width - pad, out.height - pad);
      if (title) {
        const subSize = Math.max(12, Math.round(brandSize * 0.48));
        ctx.fillStyle = "rgba(255, 252, 246, 0.72)";
        ctx.font = `400 ${subSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(title, out.width - pad, out.height - pad - brandSize * 1.05);
      }
      ctx.restore();
      const a = document.createElement("a");
      a.download = `aphrodite-${(title || "gift").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gift"}.png`;
      a.href = out.toDataURL("image/png");
      a.click();
    } catch { /* ignore tainted canvas or blocked downloads */ }
  };
  window.addEventListener("aphrodite:snapshot", onSnapshot);
  const onCapture = (ev: Event) => {
    if (!hero && !reveal) return;
    if (!visible || width < 32 || height < 32) return;
    const detail = (ev as CustomEvent<{ resolve?: (url: string) => void }>).detail;
    if (!detail?.resolve) return;
    try {
      renderer.shadowMap.needsUpdate = true;
      render();
      detail.resolve(canvas.toDataURL("image/png"));
    } catch { /* ignore tainted canvas */ }
  };
  window.addEventListener("aphrodite:capture", onCapture);
  let cinemaOrbit = false;
  const onCinema = (ev: Event) => {
    if (!hero && !reveal) return;
    const enabled = Boolean((ev as CustomEvent<{ enabled?: boolean }>).detail?.enabled);
    cinemaOrbit = enabled;
    if (enabled) {
      spin.yaw = spin.tilt = 0;
      lastSteer = performance.now();
    }
  };
  window.addEventListener("aphrodite:cinema", onCinema);
  let glassStart: number | null = null, glassSoundPlayed = false;
  const GLASS_DELAY = 1.6, GLASS_DUR = 1.15;
  armShatterAudio();
  const resetGlassShatter = (delay = GLASS_DELAY) => {
    if (!brokenGlass || !motion) { glassStart = null; glassSoundPlayed = false; return; }
    glassStart = boxNow() + delay;
    glassSoundPlayed = false;
  };
  let cinemaLook: CinemaLook | undefined, lensFlareOn = false, overcastSky = false;
  /** Under the sea: the water is clear a long way out, then melts into its own blue. */
  let sea = false;
  /** Drawn (1): toon drawn as an illustrator's ink drawing (blue lines, flat pastels) rather than painted. */
  let sketch = 0;
  /** The pop-up paper book the gift stands in, when the words ask for one. */
  let book: PopupBook | null = null;
  /** Clean mesh toon (1): inside the pop-up book's toon room, the flowers lit in hard steps like its furniture, no paper. */
  let clean = 0;
  const roomInk = new THREE.Color("#2b211a");
  /** The paint's medium when the words chose one: 1 oil, 0 gouache; otherwise it follows the sun. */
  let paintMedium: number | undefined;
  const inkDay = new THREE.Color("#3a2418"), inkNight = new THREE.Color("#0b0f26"), inkDrawn = new THREE.Color(BOOK_INK), inkColor = new THREE.Color();
  // How far the flowers reach to the left and right of the middle, in the scene's turning frame.
  let flowerLeft = -1.2, flowerRight = 1.2, flowerFront = 0.6;
  /** How far out the cats and blocky people stand, either side, with their room: the camera widens to keep them in view. */
  let castReach = 0;
  /** How tall the tallest of them stands. */
  let castTall = 0;
  /** The flowers' (and any figures') own left and right edges, without the room given to things flying around them. */
  let bodyLeft = -1, bodyRight = 1;
  let latest = options.spec;
  let phase: "idle" | "out" | "in" = "idle", phaseStart = 0;
  /** How big the gift was when it started folding away (it may still have been growing in). */
  let outFrom = 1;
  /** What stands on the floor with the gift (gifts, figures, critters), growing in after it. */
  let standing: THREE.Object3D[] = [];
  /**
   * While a new scene's shaders compile (in the background, see show()), nothing is drawn and nothing moves: the last
   * picture stays up a moment, instead of the page freezing on the first frame that needs them, and every animation
   * then starts from its beginning. `shown`: the first picture has been drawn.
   */
  let holding = false, holdToken = 0, shown = false;
  let mood: Atmosphere = atmosphereFor(options.spec);
  // The mood's air turns with the scene when dragged, so hearts and fireflies keep their places around the flowers.
  const airGroup = new THREE.Group();
  scene.add(airGroup);
  let air = makeAir(mood.air, mood.airColor, hero);
  airGroup.add(air.points);
  // top: how far above the floor the subject reaches, so short canvases pull back far enough to show all of it.
  // shift: how far the camera slides along x, to frame the flowers and a photo collage side by side.
  // minX/maxX: the whole subject's left and right edges (flowers, figures and photos), which the camera centers on.
  // front: how far toward the viewer the subject reaches (figures standing in front of the flowers), so they stay in frame.
  // (stand: how tall the people and cats standing on the floor are, so their heads and feet stay in the picture.)
  const view = { above: 1.8, distance: 8.2, elevation: 1, radius: 1.45, top: 0, shift: 0, minX: -1.2, maxX: 1.2, front: 0.6, stand: 0 }, viewTarget = { ...view };

  const applyAtmosphere = (blend: number) => {
    key.color.lerp(new THREE.Color(mood.key), blend); key.intensity += (mood.keyI - key.intensity) * blend;
    rim.color.lerp(new THREE.Color(mood.rim), blend); rim.intensity += (mood.rimI - rim.intensity) * blend;
    hemi.color.lerp(new THREE.Color(mood.sky), blend); hemi.groundColor.lerp(new THREE.Color(mood.ground), blend);
    kicker.color.lerp(new THREE.Color(mood.kicker), blend);
    renderer.toneMappingExposure += (mood.exposure - renderer.toneMappingExposure) * blend;
    scene.environmentIntensity += (mood.env - scene.environmentIntensity) * blend;
  };
  let zoom = 1, zoomTarget = 1, insetRight = 0, insetNow = 0;
  // Dragging slides the camera across and up/down in front of the scene (it doesn't turn it); `pan` eases after `panTarget`.
  const pan = { x: 0, y: 0 }, panTarget = { x: 0, y: 0 };
  /** The mouse's look-around: how far it turns the view around the gift, and how far it lifts or lowers the eye. */
  const LOOK_TURN = THREE.MathUtils.degToRad(8), LOOK_TILT = THREE.MathUtils.degToRad(2.5);
  /** Where the mouse asks the view to be (-1 to 1 each way), and the view itself, following on a soft spring. */
  const aim = { x: 0, y: 0 }, steer = { x: 0, y: 0, vx: 0, vy: 0 };
  /** When the mouse last steered (ms), how much of the idle sway shows (0–1), and the drag turn as it eases in. */
  let lastSteer = -Infinity, idle = 1, turnY = 0, turnNow = 0;
  /** How far the view is zoomed in past its fitted framing, 0 (not at all) to 1 (as far as it goes). */
  const zoomedInBy = () => THREE.MathUtils.clamp((0.97 - zoom) / (0.97 - 0.54), 0, 1);
  /** The furthest the scene ever turns from facing the viewer, either way (35°): enough to walk a little around it. */
  const MAX_TURN = THREE.MathUtils.degToRad(35);
  /** How far the eye may be lowered (a touch) or raised above its eye-level start, when orbited. */
  const TILT_MIN = THREE.MathUtils.degToRad(-2), TILT_MAX = THREE.MathUtils.degToRad(22);
  /** The orbit's tilt: where it's asked to be, and where it is, easing after it. */
  let tiltY = 0, tiltNow = 0;
  // Camera clamping helpers declared above show() so initial gift loads with cameraLimits never hit TDZ!
  const turnTo = (y: number) => {
    const lim = current?.cameraLimits?.maxTurn ?? MAX_TURN;
    return THREE.MathUtils.clamp(y, -lim, lim);
  };
  const tiltTo = (y: number) => THREE.MathUtils.clamp(
    y,
    current?.cameraLimits?.minTilt ?? TILT_MIN,
    current?.cameraLimits?.maxTilt ?? TILT_MAX,
  );
  const zoomTo = (z: number) => THREE.MathUtils.clamp(
    z,
    current?.cameraLimits?.minZoom ?? 0.54,
    current?.cameraLimits?.maxZoom ?? 1.35,
  );
  let camDistance = 8;
  let skyHeroFraming = 0;
  const corner = new THREE.Vector3(), centerFix = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3();
  // Smooth cinematic camera-follow state for flying characters (e.g. Jirachi soaring along organic 3D curves).
  const baseCamPos = new THREE.Vector3(), baseCamLook = new THREE.Vector3();
  const flyWorldPos = new THREE.Vector3(), flyAnchorPos = new THREE.Vector3(), flyDelta = new THREE.Vector3(), flyLookPos = new THREE.Vector3();
  const camFollow = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  let flyTarget: { point: THREE.Object3D; anchor: THREE.Object3D; weight: number; restY: number } | null = null;
  let flyFocusDist = 8, flyFocusBlend = 0;
  /** How far the camera may slide from center, in world units: enough to look around, never so far the scene leaves the screen. */
  const panLimit = () => {
    const ps = current?.cameraLimits?.panScale ?? 1;
    return {
      x: (Math.max(0.5, (view.maxX - view.minX) * 0.32) + (1 - Math.min(zoom, 1)) * 2.5) * ps,
      y: (Math.max(0.35, (Number.isFinite(view.top) ? view.top : 2) * 0.22) + (1 - Math.min(zoom, 1)) * 1.6) * ps,
    };
  };
  const clampPan = (p: { x: number; y: number }) => {
    const limit = panLimit();
    p.x = THREE.MathUtils.clamp(p.x, -limit.x, limit.x); p.y = THREE.MathUtils.clamp(p.y, -limit.y, limit.y);
  };
  const placeCamera = () => {
    // Pull back far enough that the scene's full width fits, so tall or narrow canvases never crop it.
    // Fitted to the part of the canvas left visible beside a panel (the note), if one covers the right side.
    const visibleAspect = width && height ? Math.max(0.3, (width - insetNow) / height) : camera.aspect || 1;
    const halfWidth = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * visibleAspect);
    // And far enough that the top of the subject fits under the top edge (wide, short canvases cut it off otherwise).
    const halfHeight = THREE.MathUtils.degToRad(camera.fov / 2), designed = view.distance * stageDistance;
    // (A height that isn't a number never moves the camera: it would leave the scene blank.)
    const reach = Number.isFinite(view.top) ? Math.max(0, view.top - view.above) : 0;
    const tall = Math.min(designed * 1.6, (reach * 1.12) / Math.tan(halfHeight));
    const cinemaPull = cinemaLook === "film" ? 0.8 : cinemaLook ? 0.88 : 1;
    // Never let maxDistance crop the subject horizontally on narrow portrait phones (aspect < 1)!
    const fitWidthDist = (view.radius * (visibleAspect < 0.9 ? 1.22 : 1.08)) / Math.tan(halfWidth);
    const rawDist = Math.max(designed, fitWidthDist, tall) * zoom * cinemaPull;
    const maxAllowedDist = current?.cameraLimits?.maxDistance;
    const effectiveMaxDist = maxAllowedDist
      ? Math.max(maxAllowedDist, fitWidthDist * Math.max(1.06, zoom))
      : undefined;
    const distance = effectiveMaxDist ? Math.min(rawDist, effectiveMaxDist) : rawDist;
    const targetY = floor + view.above;
    // The camera looks down at the target from a fixed height; dragging slides it (below), never tilts or orbits it.
    // The scene and its ground never tilt, so nothing can swing down through the floor.
    const lift = view.elevation * stageElevation * (distance / (view.distance * stageDistance)) * (cinemaLook && !current?.pedestal ? 0.62 : 1);
    const radius = Math.hypot(lift, distance);
    // Eye level: a raised subject (a bouquet or vase on its stand) is seen almost straight on, about 4° from above, so
    // it stands in front of the viewer instead of being looked down into; scenes on the ground (a meadow, a pond) a
    // little more, 4–6°, so the ground still reads. The centering below then lifts the camera to the subject's middle.
    const pitch = current?.pitch ?? (cinemaLook && !current?.pedestal
      ? THREE.MathUtils.clamp(Math.atan2(lift, distance) * 0.65, 0.035, 0.068)
      : current?.pedestal
        ? THREE.MathUtils.clamp(Math.atan2(lift, distance) * 0.4, 0.05, 0.075)
        : THREE.MathUtils.clamp(Math.atan2(lift, distance), 0.07, 0.105));
    camera.position.set(view.shift, targetY + Math.sin(pitch) * radius, Math.cos(pitch) * radius);
    camera.lookAt(view.shift, targetY, 0);
    // Centered on the subject's real outline in world space: its left and right edges, from the floor to its top, as the
    // camera actually sees them (so perspective and the camera's height are accounted for). The camera then slides,
    // without turning, until that outline sits in the middle of the picture.
    if (camera.view?.enabled) camera.clearViewOffset();
    const top = Number.isFinite(view.top) && view.top > 0.2 ? view.top : view.above * 2;
    const outline = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    const measure = () => {
      camera.updateMatrixWorld();
      outline.minX = outline.minY = Infinity; outline.maxX = outline.maxY = -Infinity;
      // The top at the subject's middle depth; the floor out to its front, where figures stand nearer the camera.
      // People and cats standing out front: their heads, and a little floor below their feet.
      const lowerY = placeGroundDrop > 0 ? floor - placeGroundDrop : floor;
      const frontLowerY = floor - Math.max(view.stand * 0.12, placeGroundDrop);
      for (const x of [view.minX, view.maxX]) for (const [y, z] of [[floor + Math.max(top, view.stand), 0], [lowerY, 0], [frontLowerY, view.front]]) {
        corner.set(x, y, z).project(camera);
        outline.minX = Math.min(outline.minX, corner.x); outline.maxX = Math.max(outline.maxX, corner.x);
        outline.minY = Math.min(outline.minY, corner.y); outline.maxY = Math.max(outline.maxY, corner.y);
      }
      return Number.isFinite(outline.minX + outline.maxX + outline.minY + outline.maxY);
    };
    camera.updateMatrixWorld();
    camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    let reachNow = radius;
    // Two passes: pull back if the outline is taller than the picture (unless zoomed in or exact macro/vista camera is locked), then center it.
    const exactFrame = Boolean(current?.cameraLimits?.maxDistance && (latest?.setting === "portrait" || latest?.setting === "lanternhill"));
    for (let pass = 0; !exactFrame && pass < 2 && measure(); pass++) {
      // Room: most of the picture's height. The width is already fitted above to the scene's designed reach
      // (view.radius); fitting it again to every stray grass blade or circling butterfly pulled a meadow nearly three
      // times farther away than designed in the studio's preview, leaving the flowers tiny.
      const zoomedIn = Math.min(zoom, 1);
      const over = (outline.maxY - outline.minY) / (1.8 / zoomedIn);
      if (over > 1 && !current?.cameraLimits?.maxDistance) {
        const back = reachNow * (over - 1);
        camera.position.addScaledVector(camera.getWorldDirection(centerFix), -back);
        reachNow += back;
        if (!measure()) break;
      }
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * reachNow, halfW = halfH * camera.aspect;
      centerFix.set(0, 0, 0)
        .addScaledVector(camRight, ((outline.minX + outline.maxX) / 2) * halfW)
        .addScaledVector(camUp, ((outline.minY + outline.maxY) / 2) * halfH);
      camera.position.add(centerFix);
    }
    // Low-angle sky composition for Jirachi / shooting-star skies: keep the camera below eye level looking gently up
    // while giving generous starry-sky headroom behind & above Jirachi for the Genshin-style wish star sweep!
    if (skyHeroFraming > 0 && !exactFrame) {
      const skyHalfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * reachNow;
      camera.position.addScaledVector(camUp, skyHalfH * 0.16 * skyHeroFraming);
      if (camera.position.y < floor + 0.42) camera.position.y = floor + 0.42;
    }
    camDistance = reachNow;
    // Orbiting up and down (and the mouse's gentle look): the eye rises or sinks on an arc around the subject's
    // middle, still looking straight at it, so the gift stays centered. It starts at eye level; only the viewer lifts it.
    const minTiltLim = current?.cameraLimits?.minTilt ?? TILT_MIN;
    const maxTiltLim = current?.cameraLimits?.maxTilt ?? TILT_MAX;
    const tilt = THREE.MathUtils.clamp(steer.y * LOOK_TILT + tiltNow, minTiltLim, maxTiltLim + LOOK_TILT);
    if (tilt) {
      camera.getWorldDirection(centerFix);
      const middle = camera.position.clone().addScaledVector(centerFix, reachNow);
      camera.position.sub(middle).applyAxisAngle(camRight, -tilt).add(middle);
      camera.lookAt(middle);
    }
    // Never let downward tilt or low sky framing dip below the grass canopy in meadows/fields or below the stage floor.
    const minSafeCamY = floor + (latest?.setting === "meadow" || field ? 0.92 : skyHeroFraming > 0 ? 0.46 : 0.28);
    if (camera.position.y < minSafeCamY && latest?.setting !== "underwater") {
      camera.getWorldDirection(centerFix);
      const lookPoint = camera.position.clone().addScaledVector(centerFix, reachNow);
      camera.position.y = minSafeCamY;
      camera.lookAt(lookPoint);
    }
    // When dragged (or zoomed in), the camera slides across and up/down, and keeps looking most of the way back toward
    // the middle, so nearer things shift more than farther ones (real perspective) and the scene never slides away.
    if (pan.x || pan.y) {
      const lookAt = camera.position.clone().addScaledVector(camera.getWorldDirection(centerFix), reachNow);
      camera.position.x += pan.x; camera.position.y += pan.y;
      camera.lookAt(lookAt.x + pan.x * 0.35, lookAt.y + pan.y * 0.35, lookAt.z);
    }
    camera.updateMatrixWorld();
    // Save base framed camera pose & look target so smooth flight tracking applies cleanly on the exact same frame!
    baseCamPos.copy(camera.position);
    baseCamLook.copy(camera.position).addScaledVector(camera.getWorldDirection(centerFix), reachNow);
    // …and centered in it: the picture slides left by half the covered width.
    if (insetNow > 1 && width && height) camera.setViewOffset(width, height, insetNow / 2, 0, width, height);
    // Haze begins just past the far side of the subject, measured from where the camera really is.
    const fog = scene.fog as THREE.Fog | null;
    // Toon's world thins into the paper just behind the subject, so the scene sits on the page like a little diorama.
    // (The pop-up book's fanned leaves reach far behind it: they stay clear of the haze.)
    if (fog) { fog.near = camDistance + view.radius * (book ? 1.6 : toon && !clean ? 0.35 : 0.9); fog.far = fog.near + (hero ? 9 : 8) * (toon && !book ? 0.5 : 1); }
    // A painted landscape keeps its distance: the hills, groves and sea fade slowly into the haze (aerial perspective).
    if (fog && field) { fog.near = camDistance + 2.5; fog.far = fog.near + 38; }
    if (fog && current?.surface === "beach") { fog.near = camDistance + 26; fog.far = camDistance + 92; }
    if (fog && latest?.setting === "lanternhill") { fog.near = camDistance + 18; fog.far = camDistance + 78; }
    if (fog && latest?.setting === "portrait") { fog.near = camDistance + 22; fog.far = camDistance + 55; }
    if (fog && sea) { fog.near = camDistance * 0.5; fog.far = camDistance + 30; }
    if (fog && indoor) { fog.near = camDistance + 12; fog.far = fog.near + 24; }
    if (fog && vanGoghVignette) { fog.near = 90; fog.far = 160; }
  };


  const clearSurroundings = () => {
    for (const c of critters) c.dispose?.();
    for (const layer of layers) { layer.object.removeFromParent(); layer.dispose(); }
    for (const group of [floorGroup, companions]) { disposeArrangement(group, kit); group.clear(); }
    layers = []; critters = [];
    pokeables = []; pokeHearts = []; lovers = [];
    flyTarget = null;
    skyHeroFraming = 0;
    activeFireworks = null;
    activeSparkler = null;
    camFollow.x = camFollow.y = camFollow.z = camFollow.vx = camFollow.vy = camFollow.vz = 0;
    flyFocusBlend = 0;
    for (const w of wobbles) w.o.rotation.z = w.base;
    wobbles = [];
    clearSections();
  };
  /**
   * The rooms of a pop-up book after the first (the whole scene): one part of what the words asked for in each, on its
   * own, close up: each gift (once per kind), then the cats, at most three; while there's room, a close-up of the flowers
   * last. (A painted landscape is all one place: no close-up there, only the parts.)
   */
  type BookPart = { kind: "gift"; gift: NonNullable<FlowerSpec["gifts"]>[number] } | { kind: "cats" } | { kind: "flowers" };
  const bookParts = (spec: FlowerSpec, wild: boolean): BookPart[] => {
    const parts: BookPart[] = [], seen = new Set<string>();
    for (const g of spec.gifts ?? []) if (!seen.has(g.kind)) { seen.add(g.kind); parts.push({ kind: "gift", gift: g }); }
    if (spec.creatures.some(c => c.kind === "cat")) parts.push({ kind: "cats" });
    const some = parts.slice(0, 3);
    if (some.length < 3 && !wild) some.push({ kind: "flowers" });
    return some;
  };
  const clearSections = () => {
    borrowed?.removeFromParent(); borrowed = null; // (its parts are the flowers' own: they go with them)
    disposeArrangement(sectionGroup, kit); sectionGroup.clear();
    sections = [];
    page.from = page.to = 0; page.since = -Infinity;
  };
  /**
   * Stands each part in its room, waiting folded away (shrunk to nothing, so it's compiled with the rest) until the book
   * turns that room to the viewer. Room r is a quarter turn round the spine from the one before; each part is sized to
   * fill its room, centered on its floor and facing out of it. `copy`: the flowers, copied as they were grown; `top` and
   * `reach`: how tall and wide they stand.
   */
  const buildSections = (spec: FlowerSpec, parts: BookPart[], copy: THREE.Object3D | null, top: number, reach: number) => {
    if (!book || !current || book.rooms < 2) return;
    const D = book.spine, H = book.wall, room = D * 0.56, night = spec.sky === "night";
    const box = new THREE.Box3(), dims = new THREE.Vector3();
    parts.forEach((part, i) => {
      const r = i + 1, a = (r * Math.PI) / 2;
      const spot = new THREE.Group();
      spot.position.set(Math.sin(a) * D, 0, -D + Math.cos(a) * D);
      spot.rotation.y = a;
      const stand = new THREE.Group();
      spot.add(stand);
      let size = 1;
      if (part.kind === "flowers") {
        if (!copy) return;
        copy.position.y = -current!.base;
        stand.add(copy); borrowed = copy;
        size = THREE.MathUtils.clamp(Math.min(room / Math.max(0.3, reach), (H * 0.86) / Math.max(0.5, top)), 0.8, 1.45);
      } else if (part.kind === "gift") {
        const g = part.gift;
        const piece = giftPiece(g.kind, g.color?.hex, {
          seed: spec.seed + 977 + i * 31, night, rise: 1.2,
          hearts: /heart|love|valentine/i.test(spec.flowers.map(f => f.name[1]).join(" ")) || spec.mood === "passion" || g.color === undefined,
          birthday: spec.mood === "joy",
        });
        piece.object.updateMatrixWorld(true);
        box.setFromObject(piece.object).getSize(dims);
        size = Math.min(room / Math.max(0.05, piece.radius, Math.max(dims.x, dims.z) / 2), (H * 0.72) / Math.max(0.05, dims.y), 2.8);
        stand.add(piece.object);
        critters.push({ object: piece.object, update: t => piece.update(t) });
      } else {
        // The cats, as they are with the flowers (the same breed and coat), one or two side by side.
        const cats: { species: string; slot: number; tint?: string; tintName?: string }[] = [];
        let slot = 0;
        for (const c of spec.creatures) for (let k = 0; k < c.count; k++) if (c.kind === "cat" && cats.length < 2) cats.push({ species: c.species, slot: slot++, tint: c.tint ? toneFor(c.tint, "true", "rose").body : undefined, tintName: c.tint });
        size = Math.min(room / CAT_REACH, 2.4) * (cats.length > 1 ? 0.8 : 1);
        cats.forEach((c, k) => {
          const look = catLook(c.species, c.slot + (c.species === "cat" ? spec.seed : 0), c.tintName && c.tint ? { name: c.tintName, hex: c.tint } : undefined);
          const cat = catCast({ ...look, seed: spec.seed + k * 13 + c.species.length, watch: () => null, blooms: [], friend: () => null }, () => {
            // (Compiled as it comes in, while it waits folded away, so turning to it never stalls.)
            if (cat.object.parent) finish.precompile(cat.object).then(() => { if (!motion) render(); }, () => {});
          }, motion);
          cat.object.position.x = cats.length > 1 ? (k ? 1 : -1) * CAT_REACH * 0.75 : 0;
          cat.object.rotation.y = cats.length > 1 ? (k ? -0.35 : 0.35) : 0.25;
          stand.add(cat.object);
          critters.push(cat);
        });
      }
      stand.userData.size = size;
      stand.scale.setScalar(motion ? 1e-4 : size);
      sectionGroup.add(spot);
      sections[r] = stand;
    });
    if (toon) toonSweep(sectionGroup);
    sectionGroup.traverse(o => { if (o.userData.furCoat) o.visible = !clean; });
  };
  /**
   * The gifts given with the flowers, on the floor in front of them: each at the first place along an arc in front that's
   * clear of everything already there (WALL-E and EVE, frogs, water, the flowers' own stems and pots), facing the viewer
   * and turned a little in toward the middle. Balloons float up behind, to one side, tied to a weight on the floor.
   */
  const placeGifts = (spec: FlowerSpec, arrangement: Arrangement) => {
    const list = spec.gifts ?? [];
    if (!list.length) return;
    const R = THREE.MathUtils.clamp(arrangement.view.radius, 1.05, 1.75), size = 1.5 * THREE.MathUtils.clamp(R / 1.65, 0.75, 1.05);
    const taken: { x: number; z: number; r: number }[] = [];
    pivot.updateMatrixWorld(true);
    const local = new THREE.Vector3(), box = new THREE.Box3(), dims = new THREE.Vector3();
    for (const o of floorGroup.children) {
      const foot = o.userData.footprint as Footprint[] | undefined;
      if (foot) { foot.forEach(f => taken.push({ x: o.position.x + f.x, z: o.position.z + f.z, r: f.r })); continue; }
      box.setFromObject(o);
      if (box.isEmpty()) continue;
      floorGroup.worldToLocal(box.getCenter(local));
      box.getSize(dims);
      taken.push({ x: local.x, z: local.z, r: Math.max(dims.x, dims.z) / 2 });
    }
    if (arrangement.water) taken.push({ x: arrangement.water.x, z: arrangement.water.z, r: arrangement.water.radius + 0.12 });
    for (const spot of arrangement.spots) taken.push({ x: spot.x, z: spot.z, r: 0.16 });
    // What of the flowers stands on the ground (a meadow's stems, a vase, a laid-down bouquet): not what floats above it.
    if (!arrangement.floats) arrangement.group.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || isGround(m)) return;
      box.setFromObject(m);
      if (box.isEmpty() || box.min.y > floor + 0.5) return;
      floorGroup.worldToLocal(box.getCenter(local));
      box.getSize(dims);
      taken.push({ x: local.x, z: local.z, r: Math.min(0.7, Math.max(dims.x, dims.z) / 2) });
    });
    // (On a garden bench, along its seat.)
    // Under a giant oak, stage gift props cleanly in front of the exposed flared roots on the sunny flower clearing!
    const giftZOff = spec.heroTree ? 1.15 : 0;
    const slots = arrangement.surface === "bench" ? [[-1.55, 0.2], [1.55, 0.2], [-1.05, 0.45], [1.05, 0.45], [-1.9, -0.1], [1.9, -0.1]].map(([x, z]) => ({ x, z }))
      : [[-0.62, 0.62], [0.62, 0.62], [-0.3, 0.92], [0.32, 0.9], [-0.92, 0.3], [0.92, 0.3], [0, 1.0], [-1.08, -0.05], [1.08, -0.05], [-0.62, 1.08], [0.62, 1.08]]
        .map(([x, z]) => ({ x: x * R, z: z * R + giftZOff }));
    const behind = [{ x: -0.92 * R, z: -0.32 * R + giftZOff }, { x: 0.92 * R, z: -0.32 * R + giftZOff }];
    const top = measuredTop > 0.2 ? measuredTop : arrangement.view.above * 2;
    let reach = 0;
    list.forEach((g, k) => {
      const piece = giftPiece(g.kind, g.color?.hex, {
        seed: spec.seed + k * 31, night: spec.sky === "night", rise: Math.max(0.9, (top - 1.05) / size),
        hearts: /heart|love|valentine/i.test(spec.flowers.map(f => f.name[1]).join(" ")) || spec.mood === "passion" || g.color === undefined,
        birthday: spec.mood === "joy",
      });
      const r = piece.radius * size;
      const at = (piece.floats ? behind : slots).find(c => taken.every(t => Math.hypot(c.x - t.x, c.z - t.z) >= t.r + r + 0.05));
      if (!at) { disposeArrangement(piece.object, kit); return; }
      taken.push({ ...at, r });
      piece.object.position.set(at.x, 0, at.z);
      piece.object.rotation.y += -at.x * 0.28;
      piece.object.scale.setScalar(size);
      floorGroup.add(piece.object);
      critters.push({ object: piece.object, update: t => piece.update(t) });
      reach = Math.max(reach, Math.hypot(at.x, at.z) + r);
    });
    // The camera frames the gifts too, wherever they ended up.
    if (reach * 1.06 > arrangement.view.radius) arrangement.view = { ...arrangement.view, radius: reach * 1.06, distance: arrangement.view.distance * (reach * 1.06) / arrangement.view.radius };
  };
  const surround = (spec: FlowerSpec, arrangement: Arrangement) => {
    const centerY = floor + arrangement.view.above, night = spec.sky === "night";
    // Clouds go where the camera will be looking: the upper part of the frame, behind the scene.
    const camY = centerY + arrangement.view.elevation * stageElevation, depth = arrangement.view.distance * stageDistance, cloudZ = -2;
    const pitch = Math.atan2(centerY - camY, depth), halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const cloudY = camY + (depth - cloudZ) * Math.tan(pitch + halfFov * 0.62);
    const water = arrangement.water;
    const surface: Surface = water ? { y: holder.position.y + water.y, radius: water.radius, x: water.x, z: water.z } : { y: floor, radius: hero ? 1.3 : 1, x: 0, z: 0 };
    // Mount world weather (3D falling snow, rain, mist, shimmer) inside `weatherGroup` which turns 1:1 with the
    // scene (`viewTurn`), so snowflakes stay anchored in true 3D world space instead of following the camera!
    const add = (layer: Layer) => { layers.push(layer); weatherGroup.add(layer.object); };
    if (spec.weather.includes("rain")) add(rain({ count: hero ? 650 : 360, top: cloudY, floor, surface, night }));
    if (spec.weather.includes("clouds") || spec.weather.includes("rain")) {
      add(clouds({ count: hero ? 3 : 2, y: cloudY, z: cloudZ, dark: spec.weather.includes("rain"), tint: night ? "#5a6890" : spec.sky === "sunset" ? "#ffd2c6" : spec.weather.includes("rain") ? "#9aa8bf" : "#f4f7fb" }));
    }
    if (spec.weather.includes("snow")) {
      const snowRadius = Math.max(7.5, arrangement.view.radius * 3.2);
      add(snow({ count: hero ? 520 : 320, top: cloudY, floor, radius: snowRadius }));
    }
    if (spec.santaSleigh) {
      // Cross-scene Flying Papercraft Santa & 4 Reindeer Sleigh soaring cleanly above WALL-E & EVE / snowy meadows / dioramas!
      const isBareRobots = Boolean(spec.bare);
      const sleigh = buildPapercraftSantaSleighOverlay(spec, {
        altitude: isBareRobots ? 1.26 : Math.max(2.35, arrangement.view.above + 1.15),
        scale: isBareRobots ? 0.27 : 0.44,
        seed: spec.seed + 911,
      });
      floorGroup.add(sleigh.group);
      critters.push({ object: sleigh.group, update: t => sleigh.update(t) });
      // Frame both the ground heroes (WALL-E & EVE / meadow) AND Santa's flying sleigh cleanly in one cinematic shot!
      if (isBareRobots) {
        arrangement.view = {
          ...arrangement.view,
          above: arrangement.view.above + 0.34,
          distance: arrangement.view.distance * 1.48,
          radius: arrangement.view.radius * 1.38,
        };
      }
    }
    // Volumetric 3D cloud mist, rolling fog, dry ice, and colored smoke fog are rendered via the hardware-depth
    // post-processing `VolumetricFogPass` (3D Tri-Noise raymarching + JBU), so no flat ground sprites are needed here.
    const ownLight = spec.setting === "moonpond"; // its fireflies and glow are its own
    if (spec.effects.includes("shimmer") && !ownLight) {
      const center = water ? new THREE.Vector3(water.x, surface.y + 0.45, water.z) : new THREE.Vector3(0, centerY, 0.2);
      add(shimmer({ count: hero ? 96 : 60, center, spread: new THREE.Vector3(3.2, 1.8, 2.2), color: night ? "#d6e4ff" : "#fff1c9" }));
    }
    // Real 3D shooting stars streaking across the sky — active whenever requested ("shooting stars", "meteor shower",
    // "wish upon a star") OR automatically synced with Jirachi so its 3 wish papers blaze radiant pure white!
    const hasJirachi = spec.creatures.some(c => c.species === "Jirachi");
    const wantShootingStars = (spec.effects.includes("shootingstars") || hasJirachi)
      && spec.setting !== "underwater"
      && !spec.popup
      && !(spec.setting === "diorama" && spec.diorama === "papercraftCozyHome");
    let shootingStarsLayer: ShootingStarsLayer | undefined;
    skyHeroFraming = 0;
    if (wantShootingStars) {
      const starZ = -Math.max(28, arrangement.view.radius * 8.0);
      const starTopY = camY + (depth - starZ) * Math.tan(pitch + halfFov * 0.64);
      shootingStarsLayer = createShootingStars({
        centerY,
        skyTopY: starTopY,
        radius: arrangement.view.radius,
        night: night || spec.sky === "sunset" || spec.sky === "dawn" || spec.effects.includes("aurora"),
        jirachiMode: hasJirachi && !spec.effects.includes("shootingstars"),
        camera,
        seed: spec.seed + 385,
      });
      add(shootingStarsLayer);
      // Heroic low-angle sky camera: position the viewer slightly below looking gently up at Jirachi so the deep
      // starry sky stretches cleanly behind & above Jirachi for the sweeping Scene7 / Genshin wish star!
      const openSky = !spec.surface && spec.setting !== "portrait" && spec.setting !== "lanternhill";
      const hasGroundCompanions = spec.creatures.some(c => c.species === "Bulbasaur" || c.species === "WALL-E" || c.species === "Snowman" || c.kind === "cat" || c.kind === "blocky");
      const hasPhotoLanterns = spec.collage?.layout === "lanterns";
      if (hasJirachi && (spec.effects.includes("shootingstars") || (openSky && (night || spec.effects.includes("aurora"))))) {
        const balanced = hasGroundCompanions || hasPhotoLanterns;
        skyHeroFraming = hasPhotoLanterns ? 0.18 : balanced ? 0.55 : 1;
        arrangement.pitch = hasPhotoLanterns ? -0.018 : balanced ? -0.058 : -0.108;
        arrangement.cameraLimits = {
          ...arrangement.cameraLimits,
          minTilt: Math.min(arrangement.cameraLimits?.minTilt ?? TILT_MIN, THREE.MathUtils.degToRad(-8)),
          maxTilt: Math.max(arrangement.cameraLimits?.maxTilt ?? TILT_MAX, THREE.MathUtils.degToRad(26)),
        };
      } else if (spec.effects.includes("shootingstars") && openSky) {
        const isMeadowField = spec.setting === "meadow";
        skyHeroFraming = isMeadowField ? 0.26 : 0.55;
        arrangement.pitch = isMeadowField ? 0.015 : -0.052;
        arrangement.cameraLimits = {
          ...arrangement.cameraLimits,
          minTilt: Math.min(arrangement.cameraLimits?.minTilt ?? TILT_MIN, THREE.MathUtils.degToRad(isMeadowField ? -1 : -6)),
          maxTilt: Math.max(arrangement.cameraLimits?.maxTilt ?? TILT_MAX, THREE.MathUtils.degToRad(24)),
        };
      }
    }
    // Phase 2: Real 3D New Year Midnight Fireworks, Floating Wish Sky Lanterns & Golden Bouquet Sparkler!
    const outdoorFestive = spec.setting !== "underwater" && !spec.popup && !(spec.setting === "diorama" && spec.diorama === "papercraftCozyHome");
    if (spec.effects.includes("fireworks") && outdoorFestive) {
      activeFireworks = createFireworks({ centerY, camera, seed: spec.seed + 2027 });
      add(activeFireworks);
      if (skyHeroFraming < 0.55 && !spec.surface && spec.setting !== "portrait" && spec.setting !== "lanternhill") {
        skyHeroFraming = Math.max(skyHeroFraming, 0.52);
        arrangement.pitch = Math.min(arrangement.pitch ?? 0, -0.058);
      }
    }
    if (spec.effects.includes("skylanterns") && outdoorFestive) {
      add(createSkyLanterns({
        floor,
        centerY,
        radius: arrangement.view.radius,
        count: hero ? 30 : 20,
        camera,
        seed: spec.seed + 2028,
      }));
      if (skyHeroFraming < 0.45 && !spec.surface && spec.setting !== "portrait" && spec.setting !== "lanternhill") {
        skyHeroFraming = Math.max(skyHeroFraming, 0.48);
        arrangement.pitch = Math.min(arrangement.pitch ?? 0, -0.048);
      }
    }
    if (spec.effects.includes("sparkler") && outdoorFestive) {
      // Tuck the fizzing golden sparkler wand cleanly on the upper-right flank rising clearly above the blooms
      // (or beside the character cast when there is no central flower arrangement).
      const spX = spec.bare
        ? Math.min(1.18, Math.max(0.82, arrangement.view.radius * 0.68))
        : Math.min(0.84, Math.max(0.42, arrangement.view.radius * 0.42));
      const spY = spec.bare ? floor + 0.52 : Math.max(floor + 0.46, centerY + 0.14);
      const spZ = 0.28;
      activeSparkler = createNewYearSparkler({
        origin: new THREE.Vector3(spX, spY, spZ),
        tiltZ: -0.28,
        scale: hero ? 1.08 : 0.94,
        seed: spec.seed + 2029,
      });
      add(activeSparkler);
    }
    for (const extra of ["fireflies", "hearts"] as const) {
      if (!spec.effects.includes(extra) || mood.air === extra || (ownLight && extra === "fireflies")) continue;
      const extraAir = makeAir(extra, extra === "fireflies" ? "#ffd27a" : "#e0496b", hero);
      // Placed in the air group (so it turns with the scene); removed from it with the other layers.
      const object = extraAir.points;
      add({ object, update: t => extraAir.update(t), dispose: () => { object.removeFromParent(); extraAir.dispose(); } });
      airGroup.add(object);
    }
    // Floating 3D dandelion seed parachutes: explicitly requested ("flying dandelions", "dandelion feathers", "blowing in the wind"),
    // wind-detaching stream directly off any dandelion head (single, meadow, bouquet, vase, beach, window, toon, night),
    // OR gently drifting through an outdoor dandelion meadow (never underwater, boxed, or inside enclosed rooms).
    const dandelionMeadow = spec.setting === "meadow" && !spec.popup && spec.flowers.some(f => f.form === "dandelion");
    const liveShedding = Boolean(arrangement.group.userData.liveSheddingDandelion);
    const explicitStream = arrangement.group.userData.dandelionStream as { origin: THREE.Vector3; direction: 1 | -1 } | undefined;
    const wantSeeds = spec.effects.includes("seeds") || dandelionMeadow || liveShedding || !!explicitStream;
    if (wantSeeds && spec.setting !== "underwater" && !spec.popup) {
      const explicit = spec.effects.includes("seeds");
      const dandelionEntry = spec.flowers.find(f => f.form === "dandelion");
      const customColor = dandelionEntry
        ? (dandelionEntry.colors?.[0] ?? (spec.colors.length ? spec.colors[0] : undefined))
        : (spec.colors.length === 1 && spec.colors[0] === "lavender" ? "lavender" : undefined);
      const seedTint = customColor && customColor !== "white" ? toneFor(customColor, spec.shade, "daisy").body : undefined;
      // Resolve stream origin in `holder` local space so it stays 100% locked to the dandelion head in EVERY scene
      // (meadow, bouquet, vase, beach, window, toon, night). Live shedding solo dandelions peel their own 104 seeds directly!
      let resolvedStream: { origin: THREE.Vector3; direction: 1 | -1 } | null = explicitStream
        ? { origin: explicitStream.origin.clone(), direction: explicitStream.direction }
        : null;
      if (!resolvedStream && !liveShedding && explicit && arrangement.blooms.length) {
        const dandBlooms = arrangement.blooms.filter(b => b.userData?.isDandelion);
        if (dandBlooms.length) {
          const prevScale = holder.scale.x;
          holder.scale.setScalar(1);
          holder.updateMatrixWorld(true);
          let bestPos: THREE.Vector3 | null = null;
          const tmpW = new THREE.Vector3();
          for (const b of dandBlooms) {
            b.getWorldPosition(tmpW);
            holder.worldToLocal(tmpW);
            if (!bestPos || tmpW.y > bestPos.y) bestPos = tmpW.clone();
          }
          holder.scale.setScalar(prevScale);
          if (bestPos) {
            resolvedStream = {
              origin: bestPos.add(new THREE.Vector3(-0.05, 0.08, 0.04)),
              direction: -1,
            };
          }
        }
      }
      if (resolvedStream) {
        // Continuous sweeping wind-ribbon of 3D parachutes peeling right off the dandelion blowball (parented to `holder`!).
        const stream = makeDandelionStream({
          origin: resolvedStream.origin,
          count: hero ? 48 : 32,
          sky: spec.sky,
          tint: seedTint,
          featherMap: kit.pappusFeather,
          seed: spec.seed + 521,
          direction: resolvedStream.direction,
        });
        add({ object: stream.object, update: t => stream.update(t), dispose: () => stream.dispose() });
        holder.add(stream.object);
      }
      if (!liveShedding && (!explicitStream || spec.sky === "night")) {
        const airScale = Math.max(0.55, Math.min(1, arrangement.view.distance / 4.2));
        const airBaseY = spec.bare ? floor + arrangement.view.above + 0.25 : 0;
        const targetWorldY = spec.bare ? floor + arrangement.view.above + 0.35 : holder.position.y + Math.max(0.75, arrangement.view.above * 1.05);
        const localCenterY = (targetWorldY - airBaseY) / airScale;
        const localMinY = (floor + 0.58 - airBaseY) / airScale;
        const seedsLayer = makeDandelionSeeds({
          count: resolvedStream ? (hero ? 18 : 12) : explicit ? (hero ? 56 : 38) : (hero ? 36 : 24),
          sky: spec.sky,
          tint: seedTint,
          spread: spec.bare ? new THREE.Vector3(4.6, 2.2, 3.2) : new THREE.Vector3(5.4, 2.2, 3.4),
          centerY: localCenterY,
          minY: localMinY,
          featherMap: kit.pappusFeather,
          seed: spec.seed + 313,
        });
        const object = seedsLayer.object;
        add({ object, update: t => seedsLayer.update(t), dispose: () => seedsLayer.dispose() });
        airGroup.add(object);
      }
    }

    // Creatures: perched on the arrangement, sitting in it, or circling around it.
    companions.position.y = centerY;
    let spot = 0;
    // Measure the arrangement at full size (between arrangements the holder is shrunk to nothing): a real flower top
    // for a bird to land on, and the shape of everything that stands, for fliers to go over or around.
    const shrunk = holder.scale.x;
    holder.scale.setScalar(1);
    scene.updateMatrixWorld(true);
    const scenery = readScenery(arrangement.group, companions);
    const perch = spec.creatures.some(c => c.kind === "bird") ? findPerch(arrangement.group, arrangement.blooms) : null;
    const totalButterflies = spec.creatures.reduce((sum, item) => sum + (item.kind === "butterfly" ? item.count : 0), 0);
    let butterflySlot = 0, catSlot = 0;
    const cats: THREE.Object3D[] = [];
    /** The blocky people as they're placed (after the cats): a walking cat goes to them and rubs against their legs. */
    const peopleSpots: THREE.Object3D[] = [];
    /** A cat right at this person's feet (where it really is as it walks about), for them to look down at. */
    const catAtFeet = (spot: THREE.Object3D, reach = 0.75) => {
      spot.getWorldPosition(feetAt);
      for (const cat of cats) {
        const body = (cat.children[0]?.userData.body as THREE.Object3D | undefined) ?? cat;
        body.getWorldPosition(catAt);
        if (Math.hypot(catAt.x - feetAt.x, catAt.z - feetAt.z) < reach * spot.scale.x) return body;
      }
      return null;
    };
    const feetAt = new THREE.Vector3(), catAt = new THREE.Vector3();
    // How tall the flowers stand, at full size and by their own height (a bouquet from its stems to its top, a vase with
    // its flowers): a "big" character is made that tall, so it matches the bouquet beside it.
    const flowerBox = new THREE.Box3().setFromObject(arrangement.group);
    const rawFlowersTall = flowerBox.isEmpty() ? 2 : Math.max(0.8, flowerBox.max.y - Math.max(flowerBox.min.y, floor));
    // Under a towering 6.6m giant oak, clamp character sizing reference to realistic human/meadow scale (~2.1m)
    // so cats and blocky Minecraft people ALWAYS stay naturally 5x-8x smaller than the giant tree!
    const flowersTall = spec.heroTree ? Math.min(rawFlowersTall, 2.1) : rawFlowersTall;
    // Each scene has its own scale, and a character's usual (medium) size goes with it. Where the flowers grow from the
    // ground (a meadow, a pond, a waterfall's pool) they stand about as tall as the flowers grow: up with tall
    // sunflowers, as usual among daisies. Beside a bouquet, a vase or a box (a gift) they come to about three fifths of
    // its height, so it still reads as the gift. Small is 0.7 of that; big stands taller (as tall as the bouquet, or
    // over the meadow's flowers).
    const grownHere = (["meadow", "pond", "waterfall", "moonpond"] as Setting[]).includes(spec.setting);
    const bloomBox = new THREE.Box3();
    for (const bloom of arrangement.blooms) bloomBox.expandByObject(bloom);
    const bloomsTall = bloomBox.isEmpty() ? flowersTall : bloomBox.max.y - floor;
    /** How much bigger than usual this scene draws its blocky people, at their medium size (cats keep their own). */
    const sceneScale = spec.bare ? 1 : THREE.MathUtils.clamp((grownHere ? bloomsTall * 0.95 : flowersTall * 0.6) / BLOCKY_HEIGHT, 1, 1.8);
    /** How much bigger than usual a character of this height is drawn for the size asked: small, medium, large (big). */
    const sized = (size: CreatureSize | undefined, height: number) =>
      size === "small" ? 0.7 * sceneScale : size === "large" ? Math.max(sceneScale * 1.25, THREE.MathUtils.clamp(flowersTall / height, 1.5, 2.8)) : sceneScale;
    // By water (a pond, a waterfall's pool) nobody sits on the rim stones: they stand out on the lawn with a good step of
    // grass between them and the water. Beside it, left and right, first; then on the lawn in front of it, at the sides.
    const lawnTaken = new Set<string>();
    const lawn = (side: number, room: number, front = false) => {
      const w = arrangement.water!, R = w.radius;
      for (const row of front ? [1, 0] : [0, 1]) {
        if (lawnTaken.has(`${side}:${row}`)) continue;
        lawnTaken.add(`${side}:${row}`);
        return row === 0 ? new THREE.Vector3(w.x + side * (R * 1.12 + 0.55 + room), 0, w.z + R * 0.25)
          : new THREE.Vector3(w.x + side * (R * 0.55 + room), 0, w.z + R * 1.12 + 0.95 + room);
      }
      return new THREE.Vector3(w.x + side * (R * 1.12 + 1.4 + room), 0, w.z - R * 0.3);
    };
    // The blocky people, worked out first: the cats are sized and placed around them (a cat never stands as tall as a person).
    const blockies = spec.creatures.filter(c => c.kind === "blocky").flatMap(c => {
      if (c.species === "blocky couple") return (["hoodie", "flower-dress"] as BlockySkin[]).map(skin => ({ skin, size: c.size, feeling: c.feeling }));
      const own = BLOCKY_SKINS[c.species];
      return Array.from({ length: c.count }, (_, k) => ({ skin: own[k % own.length], size: c.size, feeling: c.feeling }));
    }).slice(0, 2);
    const robotsHere = spec.creatures.some(c => c.kind === "robot");
    /** The shortest blocky person's height as they'll stand (Infinity when there's none). */
    const personTall = Math.min(...blockies.map(b => BLOCKY_HEIGHT * sized(b.size, BLOCKY_HEIGHT) * (spec.bare ? 0.62 : robotsHere ? 0.8 : 1)));
    // WALL-E and/or EVE, exactly as named, at the front: on the arrangement's own ground if it has some, otherwise on the floor.
    const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species as Robot);
    // Something fluttering about for the snowman to follow with his eyes: the first butterfly, else the first bird in the air.
    let flutter: THREE.Object3D | null = null;
    if (robots.length) {
      // the snowman stands with the robots, each in the place castPlaces gives them: alone in the middle, beside one robot, or
      // at the end of the row when WALL-E and EVE are both there (they keep their own two places and their handoff).
      const machines = robots.filter(r => r !== "Snowman" && r !== "Jirachi" && r !== "Bulbasaur"), places = castPlaces(robots);
      const snowmanAt = places.find(p => p.who === "Snowman");
      const jirachiAt = places.find(p => p.who === "Jirachi");
      const bulbasaurAt = places.find(p => p.who === "Bulbasaur");
      // Resolve each character's own held flower(s)/bouquet (supports both single `holder` AND multi-character `holds`!).
      const holdFor = (who: Robot) => spec.holds?.find(h => h.robot === who);
      const bulbaHold = holdFor("Bulbasaur");
      const jirachiHold = holdFor("Jirachi");
      const snowmanHold = holdFor("Snowman");
      const machineHold = holdFor("WALL-E") ?? holdFor("EVE");
      // Give paired characters extra shoulder clearance when Bulbasaur is holding flowers/vines wide beside them!
      if (places.length === 2 && bulbasaurAt && (bulbaHold || spec.holder === "Bulbasaur")) {
        const extra = (bulbaHold?.carry === "pair" || spec.carry === "pair") ? 0.22 : 0.12;
        for (const p of places) p.x += p.who === "Bulbasaur" ? extra : -extra;
      }
      const lone = machines.length === 1 && (snowmanAt || jirachiAt || bulbasaurAt) ? places.find(p => p.who === machines[0]) : undefined;
      const stand = new THREE.Group();
      let machineCast: Critter | null = null;
      // The models load in the background, and come in once their shaders have compiled (in the background too, or
      // the scene would stall the moment they appeared); a scene that only draws on demand redraws then.
      if (machines.length) {
        const doneMachines = trackLoad();
        const machineFlower = machineHold
          ? heldFlower(spec, kit, machineHold.flowerIdx, machineHold.color)
          : spec.holder && spec.holder !== "Snowman" && spec.holder !== "Jirachi" && spec.holder !== "Bulbasaur"
            ? heldFlower(spec, kit)
            : null;
        machineCast = robotCast({
          wallE: robots.includes("WALL-E"), eve: robots.includes("EVE"), flower: machineFlower,
          moves: spec.moves, room: spec.bare ? 1 : 0.6, facing: lone ? 0.3 : undefined, festive: spec.robotFestive,
        }, () => {
          const cast = machineCast?.object;
          const appear = () => { if (cast) cast.visible = true; doneMachines(); if (!motion) render(); };
          if (!cast?.parent) return appear();
          Promise.race([finish.precompile(cast), new Promise(done => setTimeout(done, 4000))]).then(appear, appear);
        }, motion);
        machineCast.object.visible = false;
        if (lone) machineCast.object.position.set(lone.x, 0, lone.z);
        stand.add(machineCast.object);
        critters.push(machineCast);
        pokeables.push({ object: machineCast.object, height: 0.9 });
      }
      if (snowmanAt) {
        // What's in his mittens: a little bouquet to hug, or one stem.
        const bunch = snowmanHold
          ? (snowmanHold.carry === "bunch" ? carriedBouquet(spec, kit, snowmanHold) : null)
          : (spec.holder === "Snowman" && spec.carry === "bunch" ? carriedBouquet(spec, kit) : null);
        const snowFlower = snowmanHold
          ? (!bunch ? heldFlower(spec, kit, snowmanHold.flowerIdx, snowmanHold.color) : null)
          : (spec.holder === "Snowman" && !bunch ? heldFlower(spec, kit) : null);
        const friend = machineCast?.object;
        // At a Christmas present on his own, he stands on the snow beside it (not in front of it), turned a little
        // toward it, dressed in its colors, and shows it off.
        const beside = spec.setting === "christmas" && !machines.length && !jirachiAt && !bulbasaurAt ? besidePresent(spec, arrangement.group, arrangement.stage ?? new THREE.Vector3())
          // (Beside a vase, a box or a bouquet on its stand, too: in front of the glass he'd look as if he were inside it.)
          : standAside(spec) ? { ...standAside(spec)!, gift: 0 } : null;
        const doneSnowman = trackLoad();
        const snowman = snowmanCast({
          flower: snowFlower, bunch,
          moves: (spec.moves ?? []).filter(m => m.robot === "Snowman").map(m => m.move), facing: machines.length || jirachiAt || bulbasaurAt ? -0.3 : beside ? beside.gift * 0.22 : 0,
          flurry: spec.flurry, friend: () => friend, watch: () => flutter,
          knit: knitFor(spec.setting === "christmas" ? spec.present : undefined, spec.wrap?.hex, spec.ribbon?.hex), gift: beside ? beside.gift : 0,
        }, () => { doneSnowman(); if (!motion) render(); }, motion);
        snowman.object.position.set(snowmanAt.x + (beside?.x ?? 0), 0, snowmanAt.z + (beside?.z ?? 0));
        stand.add(snowman.object);
        critters.push(snowman);
        pokeables.push({ object: snowman.object, height: 0.95 });
      }
      if (jirachiAt) {
        const bunch = jirachiHold
          ? (jirachiHold.carry === "bunch" ? carriedBouquet(spec, kit, jirachiHold) : null)
          : (spec.holder === "Jirachi" && spec.carry === "bunch" ? carriedBouquet(spec, kit) : null);
        const jirachiFlower = jirachiHold
          ? (!bunch ? heldFlower(spec, kit, jirachiHold.flowerIdx, jirachiHold.color) : null)
          : (spec.holder === "Jirachi" && !bunch ? heldFlower(spec, kit) : null);
        const friend = machineCast?.object;
        const beside = standAside(spec);
        const hasPartner = Boolean(machines.length || snowmanAt || bulbasaurAt);
        // Adapt Jirachi's randomized 3D curved flight envelope & camera-follow strength directly from the incoming scene!
        const isOpenField = !spec.popup && (spec.setting === "meadow" || spec.surface === "beach" || (spec.bare && robotsOutdoors(spec)));
        const isLandscape = Boolean(
          spec.setting === "pond" || spec.setting === "waterfall" || spec.setting === "lanternhill"
          || spec.setting === "holidaytree" || spec.setting === "diorama" || spec.setting === "christmas"
          || spec.setting === "underwater",
        );
        // Clear taller flower blooms when flying over a meadow/garden (!spec.bare), while skimming close to grass in bare open fields
        const minAlt = spec.bare ? 0.24 : 0.54;
        const maxAlt = spec.bare ? 1.12 : 1.38;
        const flightZone: JirachiFlightZone = isOpenField
          ? (hasPartner
            ? { rx: 1.25, rzBack: 1.35, rzFront: 0.78, yMin: minAlt, yMax: maxAlt - 0.14, speed: 0.72, cameraFollow: 0.58 }
            : { rx: 1.85, rzBack: 2.15, rzFront: 1.05, yMin: minAlt, yMax: maxAlt, speed: 0.84, cameraFollow: 1.0 })
          : isLandscape
            ? (hasPartner
              ? { rx: 0.85, rzBack: 0.82, rzFront: 0.62, yMin: Math.max(0.32, minAlt), yMax: maxAlt - 0.18, speed: 0.62, cameraFollow: 0.45 }
              : { rx: 1.18, rzBack: 1.18, rzFront: 0.78, yMin: Math.max(0.32, minAlt), yMax: maxAlt - 0.08, speed: 0.68, cameraFollow: 0.78 })
            : spec.bare && !hasPartner
              ? { rx: 1.08, rzBack: 1.05, rzFront: 0.72, yMin: 0.22, yMax: 0.92, speed: 0.7, cameraFollow: 0.85 }
              : { rx: 0.78, rzBack: 0.68, rzFront: 0.55, yMin: Math.max(0.34, minAlt * 0.85), yMax: maxAlt - 0.16, speed: 0.6, cameraFollow: 0.5 };
        const doneJirachi = trackLoad();
        const jirachi = jirachiCast({
          flower: jirachiFlower,
          bunch,
          moves: (spec.moves ?? []).filter(m => m.robot === "Jirachi").map(m => m.move),
          facing: hasPartner ? 0.18 : beside ? -0.18 : 0,
          friend: () => friend,
          watch: () => flutter,
          flightZone,
          seed: spec.seed,
          isAudible: () => isOnScreen() && !holding && phase !== "out",
          shootingStars: shootingStarsLayer,
        }, () => {
          const obj = jirachi.object;
          const appear = () => { obj.visible = true; doneJirachi(); if (!motion) render(); };
          if (!obj.parent) return appear();
          Promise.race([finish.precompile(obj), new Promise(done => setTimeout(done, 4000))]).then(appear, appear);
        }, motion);
        jirachi.object.visible = false;
        jirachi.object.position.set(jirachiAt.x + (beside?.x ?? 0), 0, jirachiAt.z + (beside?.z ?? 0));
        stand.add(jirachi.object);
        critters.push(jirachi);
        pokeables.push({ object: jirachi.object, height: 0.92, critter: jirachi });
        if (jirachi.isFlying && jirachi.followWeight > 0) {
          flyTarget = { point: jirachi.followTarget, anchor: jirachi.object, weight: jirachi.followWeight, restY: 0.5 };
        }
      }
      if (bulbasaurAt) {
        const bunch = bulbaHold
          ? (bulbaHold.carry === "bunch" ? carriedBouquet(spec, kit, bulbaHold) : null)
          : (spec.holder === "Bulbasaur" && spec.carry === "bunch" ? carriedBouquet(spec, kit) : null);
        const pairFlowers = bulbaHold ? bulbaHold.carry === "pair" : (spec.holder === "Bulbasaur" && spec.carry === "pair");
        const bulbaFlower1 = bulbaHold
          ? (!bunch ? heldFlower(spec, kit, bulbaHold.flowerIdx, bulbaHold.color) : null)
          : (spec.holder === "Bulbasaur" && !bunch ? heldFlower(spec, kit, 0) : null);
        const bulbaFlower2 = pairFlowers
          ? (bulbaHold
            ? heldFlower(spec, kit, bulbaHold.flower2Idx ?? bulbaHold.flowerIdx, bulbaHold.color2 ?? bulbaHold.color)
            : heldFlower(spec, kit, spec.flowers.length > 1 ? 1 : 0))
          : null;
        const hasPartner = Boolean(machines.length || snowmanAt || jirachiAt);
        const friend = machineCast?.object ?? (hasPartner ? stand : undefined);
        const beside = standAside(spec);
        const doneBulba = trackLoad();
        const bulba = bulbasaurCast({
          flower: bulbaFlower1,
          flower2: bulbaFlower2,
          bunch,
          moves: (spec.moves ?? []).filter(m => m.robot === "Bulbasaur").map(m => m.move),
          facing: hasPartner ? -0.18 : beside ? -0.18 : 0,
          hasPartner: hasPartner || !spec.bare,
          friend: () => friend,
          watch: () => flutter,
        }, () => {
          const obj = bulba.object;
          const appear = () => { obj.visible = true; doneBulba(); if (!motion) render(); };
          if (!obj.parent || bulbaShadersWarm) return appear();
          bulbaShadersWarm = true;
          Promise.race([finish.precompile(obj), new Promise(done => setTimeout(done, 450))]).then(appear, appear);
        }, motion);
        bulba.object.visible = false;
        bulba.object.position.set(bulbasaurAt.x + (beside?.x ?? 0), 0, bulbasaurAt.z + (beside?.z ?? 0));
        if (spec.setting === "meadow" && !spec.bare) bulba.object.scale.setScalar(1.22);
        stand.add(bulba.object);
        critters.push(bulba);
        pokeables.push({ object: bulba.hitObject ?? bulba.object, height: 0.72, critter: bulba });
      }
      if (arrangement.stage) { stand.position.copy(arrangement.stage); arrangement.group.add(stand); }
      else {
        // Their room on the floor while the models load (a gift box placed now must clear them once they arrive).
        if (!snowmanAt && !jirachiAt && !bulbasaurAt) {
          stand.position.set(robots.length > 1 ? -0.22 : -0.1, 0, 0.85);
          stand.userData.footprint = robots.length > 1 ? [{ x: -0.35, z: 0, r: 0.32 }, { x: 0.35, z: 0, r: 0.32 }] : [{ x: 0, z: 0, r: 0.34 }];
        } else {
          // (A little further forward than the robots alone: a deeper row, and a gift box must clear all of it.)
          stand.position.set(-(Math.min(...places.map(p => p.x)) + Math.max(...places.map(p => p.x))) / 2, 0, places.length > 1 ? 0.98 : 0.85);
          stand.userData.footprint = places.map(p => ({ x: p.x, z: p.z, r: 0.34 }));
        }
        floorGroup.add(stand);
        // A bouquet laid on its side lies low across their place, its stems toward the front at the left, and is seen from
        // above: they stand a little smaller (or they'd tower over it) and clear of it, a step to the right (where its
        // crown lies further back) or forward, whichever is the shorter way.
        if (spec.wrapShape === "lying") {
          const s = 0.74, foot = (stand.userData.footprint as Footprint[]).map(f => ({ x: f.x * s, z: f.z * s, r: f.r * s }));
          stand.scale.setScalar(s);
          stand.userData.footprint = foot;
          let best = { dx: 0, dz: Infinity };
          for (const dx of [0, 0.25, 0.5, 0.75]) {
            const dz = stepClear(arrangement.group, floorGroup, foot.map(f => ({ x: stand.position.x + f.x + dx, z: stand.position.z + f.z, r: f.r + 0.05 })), 0.02, 0.85, 1.2, stand);
            if (dx * 0.5 + dz < best.dx * 0.5 + best.dz) best = { dx, dz };
          }
          stand.position.x += best.dx; stand.position.z += best.dz;
        }
      }
      // Snowman and Jirachi never clip inside the scenery (a present's scarf, a vase's glass): if anything is where they
      // sit, the cast steps forward until nothing is.
      if (snowmanAt) {
        const beside = spec.setting === "christmas" && robots.length === 1 ? besidePresent(spec, arrangement.group, arrangement.stage ?? new THREE.Vector3())
          : standAside(spec);
        stand.position.z += stepClear(arrangement.group, stand, [{ x: snowmanAt.x + (beside?.x ?? 0), z: snowmanAt.z + (beside?.z ?? 0), r: SNOWMAN_ROOM }], 0.06, 0.95, 0.9, stand);
      }
      if (jirachiAt) {
        const beside = standAside(spec);
        stand.position.z += stepClear(arrangement.group, stand, [{ x: jirachiAt.x + (beside?.x ?? 0), z: jirachiAt.z + (beside?.z ?? 0), r: JIRACHI_ROOM }], 0.14, 1.02, 0.9, stand);
      }
      if (bulbasaurAt) {
        const beside = standAside(spec);
        stand.position.z += stepClear(arrangement.group, stand, [{ x: bulbasaurAt.x + (beside?.x ?? 0), z: bulbasaurAt.z + (beside?.z ?? 0), r: BULBASAUR_ROOM }], 0.04, 0.82, 0.9, stand);
      }
    }
    for (const c of spec.creatures) {
      // A creature's own color ("red butterfly"), as a vivid version of that hue.
      const tint = c.tint ? toneFor(c.tint, "true", "rose").body : undefined;
      for (let k = 0; k < c.count; k++) {
        const seed = spec.seed + k * 13 + c.species.length;
        if (c.kind === "toad") {
          const critter = amphibian(c.species, seed, tint), place = arrangement.spots[spot++];
          critter.object.rotation.y = (k % 2 ? 0.5 : -0.4);
          // Beside WALL-E and EVE, a frog is frog-sized next to them.
          if (place) { critter.object.position.copy(place); critter.object.scale.setScalar(spec.bare ? 0.62 : arrangement.water ? 0.85 : 1); arrangement.group.add(critter.object); }
          else { critter.object.position.set(k % 2 ? -0.85 : 0.85, 0, 0.55); critter.object.scale.setScalar(1.05); floorGroup.add(critter.object); }
          critters.push(critter);
        } else if (c.kind === "bird") {
          // Hummingbirds hover and probe blossoms across the arrangement; for other birds, the first perches and others fly around.
          // With no flowers to land on (the robots' bare stage), they all fly.
          // Lovebirds perch together, as a pair does.
          const mode = !arrangement.blooms.length ? "fly" : c.species === "hummingbird" ? "hover" : k > 0 && !(c.species === "lovebird" && k === 1) ? "fly" : "perch";
          const targets = mode === "hover" ? hoverTargets(arrangement.blooms, perch?.bloom, k) : undefined;
          // A yellow canary would vanish into yellow flowers: there it's the orange-gold breed.
          const species = c.species === "canary" && !tint && spec.colors.includes("yellow") ? "canary:warm" : c.species;
          const critter = bird(species, mode, seed, tint, (x, z) => scenery.heightAt(x, z, 0.35), targets, spec.bare ? 0.55 : 1);
          if (mode === "perch" && perch) {
            // Standing on the flower itself, sized to it, and riding along as it sways.
            critter.object.position.copy(perch.point);
            critter.object.scale.setScalar(THREE.MathUtils.clamp(perch.radius * 7, 1, 1.5));
            critter.object.rotation.y = 0.6;
            // The second of a pair sits right beside the first, the two turned in toward each other.
            if (k === 1) { critter.object.position.x += 0.16 * critter.object.scale.x; critter.object.rotation.y = -0.6; }
            perch.bloom.attach(critter.object);
          } else if (mode === "perch") { critter.object.position.copy(arrangement.top); critter.object.scale.setScalar(1.5); critter.object.rotation.y = 0.6; arrangement.group.add(critter.object); }
          else if (mode === "hover" && targets?.length) { critter.object.position.copy(targets[0].at); critter.object.rotation.y = targets[0].yaw; critter.object.scale.setScalar(2); companions.add(critter.object); }
          else { critter.object.scale.setScalar(spec.bare ? 0.85 : 1.3); companions.add(critter.object); } // beside the robots, bird-sized
          critters.push(critter);
        } else if (c.kind === "butterfly") {
          // Real species patterns (morpho, monarch, eggfly, violet), never borrowed from the flowers' color.
          const home = new THREE.Vector3(0, 0.34, 0.12);
          const critter = butterfly(
            c.species,
            seed,
            home,
            hero ? 1.15 : 0.95,
            tint,
            scenery,
            butterflySlot++,
            totalButterflies,
          );
          critter.object.scale.setScalar(1.2);
          flutter ??= critter.object;
          companions.add(critter.object); critters.push(critter);
        } else if (c.kind === "koi" && water) {
          const critter = koi(seed, water);
          arrangement.group.add(critter.object); critters.push(critter);
        } else if (c.kind === "cat" && catSlot < CAT_PLACES.length) {
          // Beside the flowers on the floor, turned in toward them and you: left, right, then in front on the left.
          // Further out when WALL-E, EVE or the snowman stand in front; by water, on the bank just past the rim stones. Each
          // steps forward until it's clear of the scenery.
          const [x, z, yaw] = CAT_PLACES[catSlot], wide = robots.length ? 1.3 : 1;
          const size = c.size;
          let look = catLook(c.species, catSlot + (c.species === "cat" ? spec.seed : 0), c.tint && tint ? { name: c.tint, hex: tint } : undefined);
          // With blocky people there, a cat whose coat the walking cat has comes to them: it walks over and rubs against
          // their legs. On its own, such a cat walks about every other scene (the rest groom), for variety.
          // A second cat with no one else about goes to the first: it walks over and rubs its head and side against it.
          const toCat = !blockies.length && catSlot === 1 && cats.length > 0;
          if ("model" in look && look.model === "shorthair" && !look.tint && WALKER_COATS[look.coat] && !spec.bare && (blockies.length || toCat || (spec.seed + catSlot) % 2))
            look = { walker: "fripouille", coat: WALKER_COATS[look.coat] };
          const firstCat = cats[0]?.children[0];
          const clingTo = "walker" in look && !spec.bare
            ? blockies.length
              ? () => peopleSpots.reduce<THREE.Object3D | null>((best, o) => (!best || Math.abs(o.position.x - spot.position.x) < Math.abs(best.position.x - spot.position.x) ? o : best), null)
              : toCat && firstCat ? () => firstCat : undefined
            : undefined;
          // The walking cat strolls out toward you and a little to its side, away from the flowers, and back.
          const wander = "walker" in look && !spec.bare && !clingTo ? new THREE.Vector3((Math.sign(x) || 1) * 0.45, 0, 0.9).normalize() : undefined;
          const doneCat = trackLoad();
          const cat = catCast({
            ...look, seed, watch: () => flutter, blooms: arrangement.blooms, friend: () => cats.find(o => o !== spot) ?? null, wander, cling: clingTo,
            // (What it walks round on its way to them and back: read as it sets off, when everything's in place.)
            keepOff: clingTo ? (low, high) => standingDiscs(arrangement.group, low, high) : undefined,
          }, () => { doneCat(); if (!motion) render(); }, motion);
          const spot = new THREE.Group();
          spot.position.set(x * wide, 0, z + (spec.heroTree ? 1.15 : 0));
          // On the characters' bare stage (no flowers, a close camera) a cat is cat-sized beside them, in their row.
          // (WALL-E and EVE take more room across than the snowman alone.)
          if (spec.bare) { spot.position.set(x * (robots.some(r => r !== "Snowman") ? 1.2 : 0.7), 0, 0.95 + (z - 0.5) * 0.4); spot.scale.setScalar(0.55); }
          // Beside the flowers with WALL-E, EVE or the snowman there too, a cat stays smaller than them.
          else if (robots.length) spot.scale.setScalar(0.62);
          // A small or big cat (big: as tall as the flowers), a bigger one standing further out to have the room. Never as
          // tall as a blocky person beside it, nor WALL-E, EVE or the snowman: at most about half their height.
          const catTall = "walker" in look ? 0.5 : "model" in look ? (look.model === "kitten" ? 0.38 : 0.52) : 0.45 * CAT_SCALE;
          // (Cats keep their own small size whatever the scene; only "small" or "big" changes it.)
          const grown = Math.min(size === "small" ? 0.7 : size === "large" ? THREE.MathUtils.clamp(flowersTall / catTall, 1.5, 2.8) : 1, Math.min(personTall * 0.5, robotsHere ? 0.42 : Infinity) / (catTall * spot.scale.x));
          // By water, out on the lawn (in front, when blocky people take the places beside it).
          if (water && !spec.bare) spot.position.copy(lawn(Math.sign(x) || 1, CAT_ROOM * Math.max(1, grown) * 0.6, blockies.length > 0));
          if (grown !== 1) { spot.scale.multiplyScalar(grown); if (!water) spot.position.x *= 1 + Math.max(0, grown - 1) * 0.45; }
          cat.object.rotation.y = yaw;
          spot.add(cat.object);
          // The room it's framed by while its model loads: nose to tail, a cat is about 1.2 long.
          spot.userData.footprint = [{ x: 0, z: 0, r: CAT_REACH * spot.scale.x }];
          // (and the walking cat, as far as it strolls)
          if (wander) spot.userData.footprint.push({ x: wander.x * STROLL_REACH * spot.scale.x, z: wander.z * STROLL_REACH * spot.scale.x, r: CAT_REACH * 0.8 * spot.scale.x });
          floorGroup.add(spot);
          if (!water) spot.position.z += stepClear(arrangement.group, spot, [{ x: 0, z: 0, r: CAT_ROOM * Math.max(1, grown) }], 0.04, 0.45, 0.9);
          spot.userData.cast = true;
          spot.userData.tall = catTall * spot.scale.x;
          pokeables.push({ object: (cat.object.userData.body as THREE.Object3D | undefined) ?? cat.object, height: catTall, critter: cat });
          cats.push(spot); critters.push(cat); catSlot++;
        }
      }
    }
    // The blocky pixel people, at most two: beside the flowers on the floor, past any cats, turned in toward the flowers
    // and each other, each holding one blocky flower in the flowers' color. A "blocky couple" is the boy and the girl.
    if (blockies.length) {
      const held = heldColor(spec);
      const flowerTone = toneFor(held, "true", spec.flowers[0]?.kind ?? "rose").body;
      const people: THREE.Object3D[] = [];
      // Beside a gift, clear of whatever stands low and wide at their height (a single flower's grass island, a heart box),
      // with room for a waving hand; a bouquet's wide top is over their heads, so it doesn't push them out.
      let lowReach = 0;
      if (!grownHere && !spec.bare) {
        const head = floor + BLOCKY_HEIGHT * sceneScale, part = new THREE.Box3();
        arrangement.group.traverse(o => {
          if (!(o as THREE.Mesh).isMesh || !o.visible) return;
          part.setFromObject(o);
          if (!part.isEmpty() && part.max.y < head) lowReach = Math.max(lowReach, -part.min.x, part.max.x);
        });
      }
      // Two of them doing something together (holding hands, hugging, a kiss, a slow dance, a proposal).
      const pairAct = blockies.length === 2 && !spec.bare ? spec.pair : undefined;
      const pairCasts: THREE.Object3D[] = [];
      const pairInfos: NonNullable<Parameters<typeof blockyCast>[0]["pair"]>[] = [];
      blockies.forEach(({ skin, size, feeling }, k) => {
        const pairInfo = pairAct ? { act: pairAct, role: k as 0 | 1, partner: () => pairCasts[1 - k] ?? null, centre: new THREE.Vector3(), radius: 0 } : undefined;
        if (pairInfo) pairInfos.push(pairInfo);
        // Left first, then right; further out when cats sit beside the flowers, or WALL-E, EVE or the snowman stand in front.
        const side = blockies.length > 1 ? (k ? 1 : -1) : catSlot === 1 ? 1 : -1;
        const out = Math.max((catSlot ? 1.6 : 1.18) * (robots.length ? 1.3 : 1), lowReach ? lowReach + 0.45 * sized(size, BLOCKY_HEIGHT) : 0);
        const spot = new THREE.Group();
        spot.position.set(side * out, 0, (catSlot ? 0.1 : 0.4) + (spec.heroTree ? 1.15 : 0));
        // On the characters' bare stage (no flowers, a close camera) they're sized beside WALL-E, EVE or the snowman, in their row.
        if (spec.bare) { spot.position.set(side * (robots.some(r => r !== "Snowman") ? 1.35 : 0.85), 0, 0.85); spot.scale.setScalar(0.62); }
        else if (robots.length) spot.scale.setScalar(0.8);
        // Small, as usual, or big: as tall as the flowers, standing further out to have the room.
        const grown = sized(size, BLOCKY_HEIGHT);
        // By water, out on the lawn beside it.
        if (water && !spec.bare) spot.position.copy(lawn(side, 0.35 * grown));
        // Never on top of a cat: step out and back from one sitting where it would stand.
        else for (const cat of cats) if (Math.hypot(cat.position.x - spot.position.x, cat.position.z - spot.position.z) < 0.75) { spot.position.x += side * 0.6; spot.position.z -= 0.55; }
        if (grown !== 1) { spot.scale.multiplyScalar(grown); if (!water) spot.position.x += side * Math.max(0, grown - 1) * 0.5; }
        // (They look down at a cat that comes to their feet, else at a butterfly.)
        // (A cat that comes right to their feet, they bow down to and stroke.)
        const person = blockyCast({ skin, seed: spec.seed + k * 29, flower: flowerTone, watch: () => catAtFeet(spot) ?? flutter, blooms: arrangement.blooms, friend: () => people.find(o => o !== spot) ?? null, pet: pairAct ? undefined : () => catAtFeet(spot, 0.5), feeling, pair: pairInfo }, motion);
        pairCasts[k] = person.object;
        person.object.rotation.y = -side * 0.45;
        spot.add(person.object);
        spot.userData.footprint = [{ x: 0, z: 0, r: 0.5 * spot.scale.x }]; // (shoulder to the held flower, with a little air)
        floorGroup.add(spot);
        if (!water) spot.position.z += stepClear(arrangement.group, spot, [{ x: 0, z: 0, r: 0.3 * Math.max(1, grown) }], 0.04, 0.45, 0.9);
        spot.userData.cast = true;
        spot.userData.tall = BLOCKY_HEIGHT * spot.scale.x;
        pokeables.push({ object: spot, height: BLOCKY_HEIGHT, critter: person });
        // In love: a few little hearts float up from them now and then.
        if (feeling === "love" && motion) lovers.push({ object: spot, height: BLOCKY_HEIGHT, next: boxNow() + 1.5 + k * 1.7 });
        people.push(spot); peopleSpots.push(spot); critters.push(person);
      });
      // Together, out on the left: side by side holding hands, else facing each other (turned a little toward you).
      if (pairAct && people.length === 2) {
        const scale = people[0].scale.x;
        const gap = { hands: 0.62, hug: 0.27, kiss: 0.36, dance: 0.5, propose: 0.62 }[pairAct] * scale;
        const centre = people[0].position.clone();
        centre.x -= gap / 2;
        people[0].position.set(centre.x - gap / 2, 0, centre.z);
        people[1].position.set(centre.x + gap / 2, 0, centre.z);
        const facing = { hands: [0.18, -0.18], hug: [Math.PI / 2 - 0.12, -Math.PI / 2 + 0.12], kiss: [Math.PI / 2 - 0.28, -Math.PI / 2 + 0.28], dance: [0, 0], propose: [Math.PI / 2 - 0.35, -Math.PI / 2 + 0.5] }[pairAct];
        pairCasts.forEach((o, k) => { o.rotation.y = facing[k]; });
        pairInfos.forEach((info, k) => {
          info.centre.copy(centre).sub(people[k].position).divideScalar(scale);
          info.radius = gap / 2 / scale;
        });
      }
    }
    holder.scale.setScalar(shrunk);

    /**
     * Computes exact 3D flower-beaking hover targets across any arrangement (bouquet, vase, single stem, meadow, pond, or waterfall).
     * Each target places the hummingbird in clean lateral profile with its needle beak poised right at the petal rim and aimed
     * straight into the flower's nectar center, while clamping hover altitude safely above water, pond banks, stones, and ground.
     */
    function hoverTargets(blooms: THREE.Object3D[], fallback: THREE.Object3D | undefined, slot: number): HoverTarget[] {
      const floorInComp = floor - companions.position.y;
      const waterInComp = arrangement.water ? (holder.position.y + arrangement.water.y - companions.position.y) : -Infinity;
      // Keep the hummingbird safely in the air above ground, water, raised mud banks, and shoreline stones.
      const baseMinY = Math.max(floorInComp + 0.24, waterInComp + 0.22);

      // Exact forward/upward offset of the hummingbird's needle beak tip from `critter.object.position` (at scale 2 * 0.68 = 1.36).
      const beakOffset = (pitch: number) => {
        const ab = -0.36 + pitch * 0.35, ah = -0.22 + pitch;
        const fwd = 1.36 * (0.031 * Math.sin(ab) + 0.058 * Math.cos(ab) + 0.009 * Math.sin(ah) + 0.0495 * Math.cos(ah) - 0.0017 * Math.sin(pitch) + 0.066 * Math.cos(pitch));
        const up = 1.36 * (0.031 * Math.cos(ab) - 0.058 * Math.sin(ab) + 0.009 * Math.cos(ah) - 0.0495 * Math.sin(ah) - 0.0017 * Math.cos(pitch) - 0.066 * Math.cos(pitch));
        return { fwd, up };
      };

      const tmpBox = new THREE.Box3();
      const candidates: { bloom: THREE.Object3D; nectar: THREE.Vector3; faceDir: THREE.Vector3; radius: number; score: number }[] = [];
      for (const b of blooms) {
        if (b.userData.drifting) continue;
        tmpBox.setFromObject(b);
        const nectar = companions.worldToLocal(b.localToWorld(new THREE.Vector3(0, 0.045, 0)));
        const basePos = companions.worldToLocal(b.localToWorld(new THREE.Vector3(0, 0, 0)));
        const faceDir = nectar.clone().sub(basePos).normalize();
        const radius = Math.max(tmpBox.max.x - tmpBox.min.x, tmpBox.max.z - tmpBox.min.z) * 0.5;
        const score = Math.abs(nectar.x) * 1.15 + nectar.y * 0.65 + nectar.z * 0.35 + (b === fallback ? 0.18 : 0);
        candidates.push({ bloom: b, nectar, faceDir, radius, score });
      }

      if (!candidates.length) {
        const at = new THREE.Vector3(0.32, Math.max(0.28, baseMinY), 0.14);
        return [{ at, yaw: -1.35, aimPitch: 0, probeVec: new THREE.Vector3(-0.97, 0, -0.22).normalize(), probeDepth: 0.06 }];
      }

      candidates.sort((a, b) => b.score - a.score);
      const chosen = candidates.slice(0, Math.min(6, candidates.length));
      // Order chosen blossoms around the arrangement by azimuth so transitions skirt smoothly around the outside.
      chosen.sort((a, b) => Math.atan2(a.nectar.x, a.nectar.z) - Math.atan2(b.nectar.x, b.nectar.z));

      const buildTarget = (c: typeof candidates[number], sideSign: number): HoverTarget => {
        const { nectar, faceDir, radius } = c;
        const poiseGap = THREE.MathUtils.clamp(radius * 0.36, 0.045, 0.082);
        const b0 = beakOffset(0);
        let y = Math.max(nectar.y - b0.up, baseMinY);
        let aimPitch = THREE.MathUtils.clamp(Math.atan2((y + b0.up) - nectar.y, b0.fwd + poiseGap), -0.32, 0.56);
        let b1 = beakOffset(aimPitch);
        y = Math.max(nectar.y - b1.up, baseMinY);
        aimPitch = THREE.MathUtils.clamp(Math.atan2((y + b1.up) - nectar.y, b1.fwd + poiseGap), -0.32, 0.56);
        b1 = beakOffset(aimPitch);
        const horizDist = b1.fwd + poiseGap;

        // If the flower nods horizontally (e.g. a sunflower), favor approaching its open face in lateral profile.
        const faceHoriz = Math.hypot(faceDir.x, faceDir.z);
        const baseAngle = faceHoriz > 0.42
          ? Math.atan2(faceDir.x, faceDir.z) + sideSign * 0.55
          : 1.62 * sideSign;
        const angles = [
          baseAngle,
          1.62 * sideSign,
          1.42 * sideSign,
          1.82 * sideSign,
          -1.58 * sideSign,
          1.22 * sideSign,
        ];

        const at = new THREE.Vector3(), tailCheck = new THREE.Vector3();
        let picked = false;
        search: for (const liftY of [0, 0.08, 0.16]) {
          const testY = y + liftY;
          for (const a of angles) {
            at.set(nectar.x + Math.sin(a) * horizDist, testY, nectar.z + Math.cos(a) * horizDist);
            tailCheck.set(nectar.x + Math.sin(a) * (horizDist + 0.07), testY, nectar.z + Math.cos(a) * (horizDist + 0.07));
            if (!scenery.blocked(tailCheck, 0.08)) {
              picked = true;
              break search;
            }
          }
        }
        if (!picked) {
          const a = angles[0];
          at.set(nectar.x + Math.sin(a) * horizDist, y + 0.12, nectar.z + Math.cos(a) * horizDist);
        }

        // Re-align aimPitch and exact beak-tip vector for the final hover altitude `at.y`.
        aimPitch = THREE.MathUtils.clamp(Math.atan2((at.y + b1.up) - nectar.y, horizDist), -0.32, 0.56);
        b1 = beakOffset(aimPitch);
        const yaw = Math.atan2(nectar.x - at.x, nectar.z - at.z);
        const beakTip = new THREE.Vector3(at.x + Math.sin(yaw) * b1.fwd, at.y + b1.up, at.z + Math.cos(yaw) * b1.fwd);
        const toNectar = nectar.clone().sub(beakTip);
        const dist = toNectar.length() || 0.05;
        const probeVec = toNectar.divideScalar(dist);
        const probeDepth = Math.max(0.035, dist - 0.012);
        return { at, yaw, aimPitch, probeVec, probeDepth };
      };

      const targets: HoverTarget[] = [];
      if (chosen.length === 1) {
        const primarySide = chosen[0].nectar.x < -0.05 ? -1 : 1;
        targets.push(buildTarget(chosen[0], primarySide), buildTarget(chosen[0], -primarySide));
      } else {
        chosen.forEach((c, idx) => {
          const sideSign = c.nectar.x < -0.06 ? -1 : c.nectar.x > 0.06 ? 1 : (idx % 2 === 0 ? 1 : -1);
          targets.push(buildTarget(c, sideSign));
        });
      }

      if (slot > 0 && targets.length > 1) {
        const shift = (slot * 2) % targets.length;
        return [...targets.slice(shift), ...targets.slice(0, shift)];
      }
      return targets;
    }
  };

  const show = (spec: FlowerSpec) => {
    sceneHeavy = isHeavyStackedScene(spec);
    shadowTick = 0;
    renderer.shadowMap.needsUpdate = true;
    if (bouquetPhysics) { bouquetPhysics.dispose(); bouquetPhysics = null; }
    if (impressionismStrokes) { impressionismStrokes.dispose(); impressionismStrokes = null; }
    heldDofBlend = 0;
    // Photos living inside the old arrangement go with it (they're grown again below, in the new one).
    if (collage && collageInside) { collage.dispose(); collage = null; }
    if (current) {
      (current.group.userData.heroOak as { dispose?: () => void } | undefined)?.dispose?.();
      holder.remove(current.group);
      disposeArrangement(current.group, kit);
    }
    clearSurroundings();
    const look = skyFor(spec);
    const inBook = gift === "roses" && !!spec.popup;
    const allDandelionsPre = !spec.bare && spec.flowers.length > 0 && spec.flowers.every(f => f.form === "dandelion");
    const meadowHasPath = gift === "roses" && spec.setting === "meadow" && !inBook && !allDandelionsPre && !spec.heroTree && spec.style !== "toon" && spec.style !== "sketch" && !(spec.count === 1 && !spec.heartStems);
    const meadowPathClear = meadowHasPath ? (spec.heartStems ? 2.05 : 2.55) : 0;
    const meadowPathFn = meadowHasPath ? createFieldPath(look, spec.seed, meadowPathClear, 1.5, false) : undefined;
    const avoidPath = meadowPathFn ? (x: number, z: number) => meadowPathFn(x, z, 0.55) > 0.02 : undefined;
    kit.setPetalFinish(spec.petalFinish, spec.seed);
    current = gift === "roses" ? buildArrangement(spec, kit, (hero || reveal) && !coarse, avoidPath) : keepsake(gift);
    // Approach A: True 3D Impressionism Strokes (`InstancedMesh` + `MeshSurfaceSampler` + alpha-masked oil dabs)
    // layered directly over the sculpted 6-variation impasto blooms & solid two-tone ceramic / woven cotton vase!
    if (spec.style === "vangogh" && gift === "roses") {
      impressionismStrokes = buildImpressionismStrokes(current.group, {
        seed: spec.seed,
        lite: coarse,
        maxStrokes: coarse ? 3400 : 6800,
        hideOriginal: false,
        vaseTopY: spec.setting === "vase" ? 1.28 : 0.25,
      });
    }
    holder.add(current.group);
    if (current.ready) {
      const doneLoad = trackLoad();
      const mounted = current;
      current.ready.then(() => {
        if (current === mounted) {
          if (toon) toonSweep(mounted.group);
          if (!motion) render();
        }
        doneLoad();
      }, () => doneLoad());
    }
    // In a pop-up book it stands on the book's paper floor, on a plain ground the color of the page, looked down on the
    // way an illustrator draws a little room.
    const wildBook = inBook && ["pond", "meadow", "waterfall"].includes(spec.setting);
    if (inBook) Object.assign(current, { pedestal: false, floats: false, studio: spec.room ? ROOM_BACKDROP : wildBook ? NATURE_BACKDROP : BOOK_PAPER, pitch: 0.5 });
    // The book's other rooms, and the flowers copied as they're grown now (before anything perches on them), for their close-up.
    const parts = inBook ? bookParts(spec, wildBook) : [];
    const flowersCopy = parts.some(part => part.kind === "flowers") ? current.group.clone() : null;
    options.onPages?.(null);
    holder.position.y = holderY = floor - current.base + (current.floats ? 0.35 : 0);
    const isDarkVoidSpec = Boolean(
      spec.spectrum &&
      spec.spectrum !== "sumie" &&
      spec.spectrum !== "manga" &&
      spec.spectrum !== "ukiyoe" &&
      !spec.effects.includes("aurora")
    );
    // Phase 3 Polish: Hide the harsh bright circular marble pedestal slab in night, aurora, volumetric fog,
    // shooting-star, and New Year celebration scenes so floating bouquets hover naturally with just a soft contact shadow!
    const hideMarblePedestal =
      Boolean(spec.spectrum) ||
      spec.sky === "night" ||
      spec.effects.includes("aurora") ||
      spec.effects.includes("shootingstars") ||
      spec.effects.includes("fireworks") ||
      spec.effects.includes("skylanterns") ||
      Boolean(spec.fog);
    pedestal.visible = hero && current.pedestal && !hideMarblePedestal;
    contact.visible = current.floats && !spec.spectrum;
    Object.assign(viewTarget, current.view, { shift: 0 });
    // How tall it stands, measured at full size before anything perches on it.
    const shrunk = holder.scale.x;
    holder.scale.setScalar(1);
    holder.updateMatrixWorld(true);
    viewTarget.top = measuredTop = current.frame?.top ?? reachOf(current.group, floor, current.view.above);
    const flowersTop = measuredTop;
    holder.scale.setScalar(shrunk);
    // Toon is flat paint: no occlusion shading in the creases, the ink draws them instead.
    toon = spec.style === "toon" || spec.style === "sketch" ? 1 : 0;
    sketch = spec.style === "sketch" ? 1 : 0;
    clean = inBook && spec.room && toon ? 1 : 0;
    wash = spec.style === "watercolor" ? 1 : 0;
    artMode = spec.style === "ascii" || spec.style === "pixel" || spec.style === "asciiPixel" ? spec.style : "none";
    spectrumMode = spec.spectrum;
    spectrumSoloSlice = -1;
    brokenGlass = spec.effects.includes("glass");
    if (brokenGlass) resetGlassShatter(GLASS_DELAY); else { glassStart = null; glassSoundPlayed = false; }
    cinemaLook = spec.cinema;
    lensFlareOn = spec.effects.includes("lensflare");
    overcastSky = !spec.effects.includes("aurora") && spec.weather.some(w => w === "rain" || w === "clouds" || w === "snow");
    // Reactive botanical optics (zero extra draw calls): photosynthesis SSS, Fresnel rim, crystal dew, prism, biolum & lantern glow!
    kit.photoBoost.value = spec.effects.includes("photosynthesis") ? 1 : (spec.sky === "sunset" || spec.sky === "dawn" ? 0.28 : 0.12);
    kit.fresnelBoost.value = spec.effects.includes("fresnel") ? 1 : (cinemaLook === "golden" ? 0.35 : 0);
    kit.nightMode.value = spec.sky === "night" ? 1 : 0;
    kit.crystalBoost.value = spec.effects.includes("crystaldew") ? 1 : 0;
    kit.prismBoost.value = spec.effects.includes("prism") ? 1 : 0;
    kit.biolumBoost.value = spec.effects.includes("biolum") ? 1 : 0;
    kit.fluorescentBoost.value = spec.fluorescent ? 1 : 0;
    kit.fluorescentTintBoost.value = spec.fluorescent && !spec.fluorescentSelf ? 1 : 0;
    kit.lanternBoost.value = spec.setting === "lanternhill" ? 1 : 0;
    if (spec.fluorescent) {
      kit.luminousHue.value.set(spec.fluorescent);
    } else if (spec.effects.includes("aurora") && spec.effects.includes("biolum") && !spec.colors.length) {
      kit.luminousHue.value.copy(auroraPaletteFor(spec).mid);
    } else {
      kit.luminousHue.value.copy(luminousHueFor(current.accent, spec.effects.includes("crystaldew") ? "#7dbdff" : "#9c6eff"));
    }
    const targetFov = cinemaLook === "film" ? 20 : cinemaLook ? 22 : baseFov;
    if (camera.fov !== targetFov) { camera.fov = targetFov; camera.updateProjectionMatrix(); }
    // Painted ONLY when the prompt explicitly asks for "painted", "oil painting", "gouache", "impressionist", or "brushstrokes"
    // (never forcibly smearing realistic 3D WALL-E, EVE, or Christmas snow scenes with oil/watercolor brushstrokes!).
    vanGoghActive = spec.style === "vangogh";
    painted = spec.style === "painted" || spec.style === "oil" || spec.style === "gouache";
    paintMedium = spec.style === "oil" ? 1 : spec.style === "gouache" ? 0 : undefined;
    finish.useAO(!current.noAO && !toon);
    if (toon) { toonSweep(scene); toonSweepIn = 20; }
    if (!motion) current.bloom?.settle();
    // Petals fall only when asked for, around the subject (skipped when a solo blowing flower drives its own live wind-peeling petal stream).
    const asked = motion && gift === "roses" && spec.effects.includes("petals") && !current.group.userData.liveSheddingPetals;
    petalArea.top = current.view.above + 1.7; petalArea.radius = current.view.radius * 0.95;
    // Petals and floating hearts are sized for flowers. WALL-E and EVE alone are framed about three times closer, where
    // the same petal is as big as EVE's head and the hearts float out of frame: there both come in close and small.
    const close = spec.bare ? 0.45 : 1;
    petalArea.scale = close;
    airGroup.scale.setScalar(close);
    airGroup.position.y = spec.bare ? floor + current.view.above + 0.25 : 0; // and float around them, not up in the sky
    petalArea.ground = current.water && !current.floats ? current.water.y + 0.006 : 0.004;
    const driftingAccent = current.accent;
    drifting.forEach((p, idx) => {
      p.material?.dispose();
      p.material = null;
      p.mesh.visible = asked;
      if (!asked) return;
      // Each petal fades on its own, inheriting the active artistic petal finish (broken, flame, autumn, randomized...).
      const own = kit.petal(driftingAccent, idx).clone();
      own.transparent = true;
      p.material = own; p.mesh.material = own;
      dropPetal(p, true);
    });
    if (gift === "roses") { surround(spec, current); placeGifts(spec, current); }
    // In the toon room a plush toy is one smooth soft shape, like its furniture: its hair-by-hair coat would only sparkle.
    floorGroup.traverse(o => { if (o.userData.furCoat) o.visible = !clean; });
    // Sky, haze and ground follow the recipe; the sun (or moon) in the sky becomes the key light.
    const first = !lookSet;
    sky.set(look, !motion || first); lookSet = true;
    fogTarget.copy(hazeOf(look));
    groundTarget.copy(groundFor(spec, look));
    if (toon && !clean) groundTarget.lerp(fogTarget, spec.bare || !["pond", "meadow", "waterfall"].includes(spec.setting) ? 0.6 : 0.15); // (a floor of paper)
    const allDandelions = !spec.bare && spec.flowers.length > 0 && spec.flowers.every(f => f.form === "dandelion");
    const singleDandelionOutdoor = (spec.setting === "single" || spec.setting === "spray") && allDandelions && !spec.surface && !inBook;
    const isSingleOrSpray = spec.setting === "single" || spec.setting === "spray";
    const singleShoreOutdoor = isSingleOrSpray && !allDandelions && (spec.effects.includes("aurora") || spec.sky === "night" || spec.effects.includes("crystaldew")) && !spec.surface && !inBook && !toon;
    const singleWindFlowerOutdoor = isSingleOrSpray && !allDandelions && !singleShoreOutdoor && !spec.surface && !inBook && !toon;
    const isPapercraftDiorama = spec.setting === "diorama" && !!spec.diorama?.startsWith("papercraft") && !inBook;
    const isCozyPaperHouse = isPapercraftDiorama && spec.diorama === "papercraftCozyHome";
    const isHolidayTreeHouse = spec.setting === "holidaytree" && spec.holidayTree?.world === "house" && !inBook;
    const isHolidayTreeVillage = spec.setting === "holidaytree" && spec.holidayTree?.world === "village" && !inBook;
    const isBakerIndoorHouse = spec.setting === "diorama" && spec.diorama === "gingerbreadBaker" && !inBook;
    const isDioramaOutdoor = ((spec.setting === "diorama" && !isBakerIndoorHouse && !isPapercraftDiorama) || isHolidayTreeVillage) && !inBook;
    const isBeach = current.surface === "beach" && !inBook;
    const natural = (!toon || isDioramaOutdoor) && !inBook && !isBakerIndoorHouse && !isHolidayTreeHouse && !isPapercraftDiorama && !isBeach && (spec.bare ? robotsOutdoors(spec) : (["pond", "meadow", "waterfall", "diorama", "lanternhill"].includes(spec.setting) || isHolidayTreeVillage || singleDandelionOutdoor || singleWindFlowerOutdoor)); // (toon grass is flat paint; Christmas dioramas & holiday villages stay grounded in the snowy landscape even in Mesh toon!)
    if ((groundMaterial.map !== null) !== natural) { groundMaterial.map = natural ? groundNoise : null; groundMaterial.needsUpdate = true; }
    patchy.value = natural ? 1 : 0;
    const sun = new THREE.Vector3(...look.glowDir).normalize();
    keyBase.set(sun.x * 8, Math.max(sun.y, 0.42) * 8, Math.max(sun.z, -0.2) * 8 + 4);
    // In the studio: its own wall and floor color, the haze the same, and a soft key from the upper left.
    const inStudio = !!current.studio;
    studioSet.visible = fill.visible = inStudio; ground.visible = !inStudio && spec.setting !== "portrait" && !(spec.spectrum && current.floats);
    fill.color.set("#fff8f2"); fill.intensity = 0.95;
    // The painted field: the sun or moon is behind them, so a soft light from the viewer's side keeps their faces (and
    // the meadow at their feet) lit, gentle by day and moonlit blue by night, never dark silhouettes.
    // (The open field outdoors: WALL-E, EVE and the snowman, the meadow, the pond and the waterfall.)
    field = natural;
    if ((field || isBeach) && (painted || spec.sky === "night")) { fill.visible = true; fill.color.set(spec.sky === "night" ? "#b4c4ff" : "#fff0e0"); fill.intensity = spec.sky === "night" ? (spec.bare ? 1.1 : 0.72) : 0.4; }
    // Set down somewhere real: its room (indoors, the wall's color all round and the light from the window's side), or
    // the sand or lawn under it outdoors.
    placeDispose?.(); placeDispose = undefined; placeSetSun = undefined;
    if (auroraLayer) { auroraLayer.object.removeFromParent(); auroraLayer.dispose(); auroraLayer = null; }
    disposeArrangement(placeGroup, kit); placeGroup.clear(); placeUpdate = undefined;
    // (WALL-E, EVE and the snowman outdoors, when a time of day or weather is said: an open field under that sky.)
    const dandelionColor = allDandelions ? colorFor(spec, "daisy", 0, spec.flowers[0]) : undefined;
    const fieldDandelionTint = allDandelions
      ? (spec.fluorescent && !spec.fluorescentSelf
          ? spec.fluorescent
          : dandelionColor && dandelionColor !== "white"
            ? mix(toneFor(dandelionColor, spec.shade, "daisy").body, "#ffffff", spec.fluorescent ? 0.14 : 0.35)
            : "#ffffff")
      : spec.effects.includes("seeds") ? "#fbf7ef" : undefined;
    // When a Hero Oak Tree stands centerpiece in a field full of flowers, match the endless rolling hills'
    // instanced flower carpet directly to the user's described flower colors (and hide all other background trees!).
    const heroFieldPalette: [string, string, number][] | undefined = spec.heroTree
      ? (() => {
          const out: [string, string, number][] = [];
          const seen = new Set<string>();
          const pushTone = (hex: string, eye: string, w: number) => {
            if (seen.has(hex)) return;
            seen.add(hex);
            out.push([hex, eye, w]);
          };
          spec.flowers.forEach((f, idx) => {
            const cName = colorFor(spec, f.kind, idx, f);
            const t = toneFor(cName, spec.shade, f.kind);
            const eye = f.kind === "sunflower" ? "#3b1d0c" : cName === "yellow" ? "#b86b14" : "#f4d35e";
            pushTone(t.body, eye, 1.0);
            pushTone(t.edge, eye, 0.72);
          });
          if (out.length < 3) {
            if (spec.heroTree.season === "sakura") {
              pushTone("#f9bfd2", "#ffe8a3", 0.7);
              pushTone("#fff5f8", "#f7d47c", 0.55);
            } else if (spec.heroTree.season === "autumn") {
              pushTone("#f2bd32", "#4e220c", 0.7);
              pushTone("#e06d24", "#4a1c08", 0.55);
            } else if (spec.heroTree.season === "winter") {
              pushTone("#f4f8ff", "#d4e6ff", 0.65);
              pushTone("#9ac2f4", "#fff4c2", 0.5);
            } else {
              pushTone("#f3efe6", "#e2b21f", 0.5);
              pushTone("#f1c232", "#c98a18", 0.45);
            }
          }
          return out.slice(0, 5);
        })()
      : undefined;
    const fieldOptions = {
      night: spec.sky === "night", sunset: spec.sky === "sunset" || spec.sky === "dawn", snow: spec.weather.includes("snow") || isDioramaOutdoor,
      overcast: spec.weather.length > 0 && !isDioramaOutdoor && !spec.effects.includes("aurora"), seed: spec.seed, sky: look, lite: coarse, painted,
      heavyScene: sceneHeavy,
      ...(allDandelions && !singleDandelionOutdoor ? { dandelionsOnly: true } : {}),
      ...(singleDandelionOutdoor || singleWindFlowerOutdoor || spec.setting === "lanternhill" ? { noWildflowers: true, noPath: true } : {}),
      ...(spec.setting === "lanternhill" || (spec.effects.includes("aurora") && (singleDandelionOutdoor || spec.setting === "meadow")) ? { openHorizon: true } : {}),
      ...(spec.heroTree ? { noTrees: spec.heroTree.lone, denseFlowers: true, noPath: true, ...(heroFieldPalette ? { flowerPalette: heroFieldPalette } : {}) } : {}),
      ...(isDioramaOutdoor ? { winterFlowers: true, noPath: true } : {}),
      ...(fieldDandelionTint ? { dandelionTint: fieldDandelionTint } : {}),
    };
    // (How big the scene is next to the robots, who are framed close: the field's grass, flowers and trees grow with it.)
    const fieldScale = THREE.MathUtils.clamp(current.view.distance / 3.6, 1, 2.2);
    // Outdoors on open land (the robots, a meadow, a pond, a waterfall, a Christmas winter scene, or a single blowing flower): the open field, kept clear of the scene's own
    // ground. Pure dandelion fields & solo blowing flowers roll into gentle grassy hills + treeline (no sea cutting across the horizon).
    // Under the sea: the sand, the water, the light through the waves and the fish all round.
    sea = gift === "roses" && spec.setting === "underwater" && !inBook;
    // Meadows and solo outdoor blowing flowers sit directly in one continuous, seamless rolling sea of grass (`clear: 0`),
    // eliminating every artificial circular patch! Dioramas clear their entire footprint (`3.45`) so ZERO flowers or trees ever clip any building.
    const fieldClear = singleDandelionOutdoor || singleWindFlowerOutdoor || spec.setting === "meadow" || spec.setting === "lanternhill"
      ? 0
      : isHolidayTreeVillage
        ? 6.45
        : isDioramaOutdoor
          ? Math.max(3.68, footprint(current.group) + 0.35)
          : footprint(current.group) + 0.1;
    let place = (isBakerIndoorHouse || isHolidayTreeHouse)
      ? buildProceduralChristmasHouse({ night: spec.sky === "night", sunset: spec.sky === "sunset" || spec.sky === "dawn", seed: spec.seed, hideCornerTree: isHolidayTreeHouse })
      : current.surface ? surroundings(current.surface, {
          sky: look,
          night: spec.sky === "night",
          sunset: spec.sky === "sunset" || spec.sky === "dawn",
          biolum: spec.effects.includes("biolum") || spec.effects.includes("crystaldew"),
          seed: spec.seed,
          lite: coarse,
          kit,
        })
      : sea ? undersea({ sky: spec.sky, seed: spec.seed, lite: coarse, clear: footprint(current.group), top: flowersTop, ...(spec.fish ? { fish: spec.fish } : {}) })
      : natural ? openField(kit, { ...fieldOptions, ...(spec.bare ? {} : { clear: fieldClear, ...(meadowPathClear ? { pathClear: meadowPathClear } : {}), scale: fieldScale, sea: !spec.heroTree && !spec.effects.includes("aurora") && spec.setting !== "pond" && spec.setting !== "lanternhill" && !allDandelions && !singleWindFlowerOutdoor }) }) : undefined;
    if (place && !toon && (current.surface === "picnic" || current.surface === "bench")) {
      field = true;
      const lawn = openField(kit, { ...fieldOptions, clear: current.surface === "picnic" ? 3.3 : 2.7, scale: fieldScale });
      lawn.object.position.y = -(place.groundDrop ?? 0);
      place.object.add(lawn.object);
      const own = place.update;
      place = { ...place, land: true, update: t => { own?.(t); lawn.update?.(t); } };
    }
    placeGroundDrop = place?.groundDrop ?? 0;
    ground.position.y = floor - 0.002 - placeGroundDrop;
    indoor = Boolean(place?.indoor);
    if (place) {
      placeGroup.add(place.object); placeUpdate = place.update; placeSetSun = place.setSun; placeDispose = place.dispose;
      if (place.ready) {
        const donePlace = trackLoad();
        const mountedPlace = place.object;
        place.ready.then(() => {
          if (mountedPlace.parent === placeGroup) {
            if (toon) toonSweep(mountedPlace);
            if (!motion) render();
          }
          donePlace();
        }, () => donePlace());
      }
      if (toon) toonSweep(place.object);
      if (place.indoor) { ground.visible = false; fill.visible = true; fill.intensity = 0.32; groundTarget.set(place.wall!); fogTarget.set(place.wall!); }
      else { groundTarget.set(place.ground!); patchy.value = 1; }
      if (place.land) ground.visible = false; // (its own land, hills and all, turning with the scene)
      if (place.indoor || place.key.z < 0) keyBase.copy(place.key);
    }
    // Mount real volumetric ray-marched Aurora Borealis sky canopy across ALL outdoor scenes (including outdoor winter papercraft dioramas!),
    // while strictly staying out of enclosed indoor rooms (Cozy Paper House, Baker House, pop-up books, underwater)!
    if (spec.effects.includes("aurora") && !inBook && !sea && !indoor && !isCozyPaperHouse && !isBakerIndoorHouse && !isHolidayTreeHouse) {
      const isAuroraShore = singleShoreOutdoor;
      const wantsMountains = !isPapercraftDiorama && (natural || spec.setting === "pond" || spec.setting === "moonpond" || spec.setting === "waterfall" || spec.setting === "single" || spec.setting === "spray" || spec.setting === "bouquet" || spec.setting === "vase");
      // Never spawn the hidden second-raymarch mirror lake underneath opaque open-field / meadow terrain (`place?.land || field`)!
      const wantsLake = !isPapercraftDiorama && !place?.land && !field && !isBeach && (spec.setting === "single" || spec.setting === "spray" || spec.setting === "bouquet" || spec.setting === "vase");
      auroraLayer = createAuroraSky(spec, {
        lite: coarse,
        heavyScene: sceneHeavy,
        withMountains: wantsMountains,
        withLake: wantsLake,
        lakeInnerRadius: isAuroraShore ? 1.85 : undefined,
      });
      auroraLayer.object.position.y = floor;
      scene.add(auroraLayer.object);
      if (isAuroraShore) ground.visible = false; // Sandy shore spit + mirror aurora lake replace the flat green fallback plane!
      // Subtle artistic aurora bounce fill (kept restrained so red/colored flowers stay richly saturated under a green aurora!)
      fill.visible = true;
      fill.color.copy(auroraPaletteFor(spec).ambient).lerp(new THREE.Color("#ffffff"), spec.fluorescentSelf ? 0.52 : 0.38);
      fill.intensity = spec.fluorescentSelf ? 0.28 : spec.fluorescent ? 0.38 : 0.54;
    } else if (singleShoreOutdoor) {
      // Non-aurora moonlit/crystal single shore sits cleanly in a dark midnight-water basin (no flat green floor!)
      groundTarget.set("#06111c");
      fogTarget.set(spec.sky === "night" ? "#0b1930" : fogTarget);
    }
    if (isPapercraftDiorama) {
      // Papercraft worlds bring their own continuous printed fibrous cardstock ground page;
      // raking side key casts long colored soft shadows across the paper, with gentle frontal fill!
      ground.visible = false;
      indoor = true; // keeps macro printed page crisp from fog while shadows fall cleanly across the cardstock
      fill.visible = true;
      const isCozyHome = spec.diorama === "papercraftCozyHome";
      fill.color.set(spec.sky === "night" ? (isCozyHome ? "#ffdfb0" : "#c2d0f0") : "#fff2dc");
      fill.intensity = isCozyHome ? (spec.sky === "night" ? 0.56 : 0.32) : (spec.sky === "night" ? 0.55 : 0.45);
      keyBase.set(isCozyHome ? -6.4 : -5.8, isCozyHome ? 5.8 : 7.6, isCozyHome ? 3.8 : 5.2);
      if (isCozyHome) {
        // Warm interior backup backdrop so ZERO blue sky ever leaks even on ultra-fast resize frames!
        const wallFallback = spec.sky === "night" ? "#3a2518" : spec.sky === "sunset" ? "#9e704c" : "#b8a388";
        groundTarget.set(wallFallback);
        fogTarget.set(wallFallback);
      }
    }
    // Enforce any strict indoor camera limits immediately when switching into an enclosed room!
    if (current.cameraLimits) {
      zoomTarget = zoomTo(zoomTarget);
      zoom = zoomTo(zoom);
      turnY = turnTo(turnY);
      turnNow = turnTo(turnNow);
      tiltY = tiltTo(tiltY);
      tiltNow = tiltTo(tiltNow);
      clampPan(panTarget);
      clampPan(pan);
    }
    if (inStudio) {
      groundTarget.set(current.studio!); fogTarget.set(current.studio!);
      keyBase.set(-3.6, 6.4, 5.4);
    }
    // Van Gogh Impasto Living Canvas staging:
    // Still-life scenes (vase, bouquet, single, spray, boxes, portraits) use the framed woven-cotton gallery vignette
    // with real 3D cast shadows onto the painted tabletop; open landscapes (meadow, pond, beach, diorama, underwater)
    // run full-bleed impasto brushstrokes across the entire 3D world!
    const isLandscapeForVG = field || Boolean(place) || inBook || sea
      || ["meadow", "pond", "moonpond", "waterfall", "lanternhill", "diorama", "christmas", "holidaytree", "underwater"].includes(spec.setting);
    vanGoghVignette = vanGoghActive && !isLandscapeForVG;
    if (vanGoghActive) {
      const vgPal = vanGoghPaletteFor(spec);
      vgCanvasCol.set(vgPal.canvas);
      vgWallCol.set(vgPal.wall);
      vgTableCol.set(vgPal.table);
      vgLineCol.set(vgPal.line);
      vgOrbCol.set(vgPal.orb);
      vanGoghShadowMat.color.set(vgPal.shadow);
      vanGoghShadowMat.opacity = spec.sky === "night" ? 0.68 : 0.58;
    }
    if (vanGoghVignette) {
      sky.mesh.visible = false;
      ground.visible = false;
      studioSet.visible = false;
      pedestal.visible = false;
      contact.visible = false;
      vanGoghShadowFloor.visible = true;
      renderer.setClearColor(vgCanvasCol, 1);
      // Warm upper-right sun key matching the painted upper-right Sun orb (casts sculptural shadow to lower-left!)
      keyBase.set(5.2, 6.2, 4.4);
      fill.visible = true;
      fill.color.set(spec.sky === "night" ? "#a6beff" : "#fff3d6");
      fill.intensity = spec.sky === "night" ? 0.85 : 0.62;
      const keepAir = spec.effects.some(e => e === "hearts" || e === "fireflies" || e === "shimmer");
      airGroup.visible = keepAir;
    } else {
      sky.mesh.visible = true;
      vanGoghShadowFloor.visible = false;
      renderer.setClearColor("#161d2e", 1);
      airGroup.visible = true;
    }
    // The pop-up book: sized to hold the flowers and everything standing with them on its floor (a disc of their own
    // reach in the middle, the rest where they stand), the studio's backdrop moved back behind its fanned leaves.
    book = null;
    studioSet.scale.z = 1;
    if (inBook) {
      const shrunkTo = holder.scale.x;
      holder.scale.setScalar(1);
      pivot.updateMatrixWorld(true);
      const middle = footprint(current.group);
      const around: Footprint[] = [{ x: 0, z: 0, r: middle }];
      for (const o of floorGroup.children) {
        const bounds = new THREE.Box3().setFromObject(o);
        if (bounds.isEmpty()) continue;
        const center = floorGroup.worldToLocal(bounds.getCenter(new THREE.Vector3())), size = bounds.getSize(new THREE.Vector3());
        around.push({ x: center.x, z: center.z, r: Math.max(size.x, size.z) / 2 });
      }
      holder.scale.setScalar(shrunkTo);
      const roomReach = Math.max(...around.map(a => (Math.abs(a.x) + Math.abs(a.z)) / Math.SQRT2 + a.r));
      book = popupBook({ reach: roomReach, top: measuredTop, around, seed: spec.seed, night: spec.sky === "night", lite: coarse, toon: !!spec.room, rooms: 1 + parts.length, ...(wildBook ? { nature: spec.setting as "pond" | "meadow" | "waterfall", sky: spec.sky } : {}) });
      placeGroup.add(book.object);
      if (toon) toonSweep(book.object); // (now, so it's compiled drawn before it opens)
      buildSections(spec, parts, flowersCopy, flowersTop, middle);
      const f = book.frame;
      // (Its top as seen from above: the walls' far tops show above the near ones.)
      current.frame = { top: f.top - f.back * 0.3, minX: f.minX, maxX: f.maxX, front: f.front * 1.08 };
      current.view = { above: f.top * 0.4, distance: 4, elevation: 0, radius: Math.max(-f.minX, f.maxX) };
      viewTarget.top = measuredTop = current.frame.top;
      studioSet.scale.z = Math.max(1, (2.5 - book.deepest) / 3.7); // (behind every room, whichever faces the viewer)
      if (!motion) book.pose(99, 99);
    }
    const reach = book ? Math.max(4.6, -book.frame.minX, book.frame.maxX, -book.frame.back) * 1.05 : spec.heroTree ? 9.2 : isPapercraftDiorama ? 9.8 : isBeach ? 6.8 : inStudio ? 4.6 : 3.2;
    if (key.shadow.camera.right !== reach) {
      key.shadow.camera.left = key.shadow.camera.bottom = -reach; key.shadow.camera.right = key.shadow.camera.top = reach;
      key.shadow.camera.far = spec.heroTree ? 34 : 20;
      key.shadow.camera.updateProjectionMatrix();
    }
    key.position.copy(keyBase).applyAxisAngle(UP_AXIS, keyTurn(sky.mesh.rotation.y));
    // The light all round, from this scene's own world: its sky, its ground (or studio wall) and its sun or moon.
    scene.environment = skyLight.capture(look, groundTarget, { indoor: (!natural && !spec.bare && !(place && !place.indoor)) || !!place?.indoor, studio: current.studio ?? (place?.indoor ? place.wall : undefined), sunlight: spec.sky === "night" ? 6 : 14 });
    current.setSun?.(sun, new THREE.Color(look.glow));
    place?.setSun?.(sun, new THREE.Color(look.glow));
    current.setRipple?.(spec.weather.includes("rain") ? 2.4 : 1);
    if (!motion || first) { (scene.fog as THREE.Fog).color.copy(fogTarget); groundMaterial.color.copy(groundTarget); }
    // Where the flowers (and anything on the floor with them) really reach to the left and right, measured from their
    // real shape in the scene's own turning frame. The photos turn with the scene, so this is all the room they need.
    // Fliers (EVE in the air, birds) circle, so they count by how far out they fly.
    const was = holder.scale.x;
    holder.scale.setScalar(1); // measured at full size, even while it's about to grow in
    pivot.updateMatrixWorld(true);
    const profile: number[] = [];
    const mark = (x: number, height: number, r: number) => {
      // Counted in the bands around it too, as the flowers bob gently up and down.
      for (let b = Math.floor((height - r - 0.1) / BAND); b <= Math.floor((height + r + 0.1) / BAND); b++) if (b >= 0) profile[b] = Math.min(profile[b] ?? Infinity, x - r);
    };
    const inPivot = spreadX(current.group, pivot, mark);
    castTall = Math.max(0, ...floorGroup.children.filter(o => o.userData.cast).map(o => (o.userData.tall as number | undefined) ?? 0));
    castReach = Math.max(0, ...floorGroup.children.filter(o => o.userData.cast).flatMap(o => ((o.userData.footprint as Footprint[] | undefined) ?? []).map(f => Math.abs(o.position.x + f.x) + f.r)));
    const floorBox = new THREE.Box3(), floorMin = new THREE.Vector3(), floorMax = new THREE.Vector3();
    const onFloor = floorGroup.children.map(o => {
      const e = spreadX(o, floorGroup, mark);
      // Include full 3D bounding box of every floor prop (teddy bear, chocolate box lid, robots, gifts, snowmen)
      // in `profile` with a clean clearance margin so NO photo collage ever intersects a floor prop!
      floorBox.setFromObject(o);
      if (!floorBox.isEmpty()) {
        floorMin.copy(floorBox.min); floorMax.copy(floorBox.max);
        const h0 = Math.max(0, floorMin.y - floor);
        const h1 = Math.max(h0 + 0.1, floorMax.y - floor + 0.14);
        const padMinX = e.min - 0.14;
        for (let b = Math.floor(h0 / BAND); b <= Math.floor(h1 / BAND); b++) {
          if (b >= 0) profile[b] = Math.min(profile[b] ?? Infinity, padMinX);
        }
      }
      // Characters still loading count by the room they're given, up to about their height.
      for (const f of (o.userData.footprint as Footprint[] | undefined) ?? []) {
        e.min = Math.min(e.min, o.position.x + f.x - f.r); e.max = Math.max(e.max, o.position.x + f.x + f.r); e.front = Math.max(e.front, o.position.z + f.z + f.r);
        for (let b = 0; b * BAND < 1.65; b++) profile[b] = Math.min(profile[b] ?? Infinity, o.position.x + f.x - f.r - 0.14);
      }
      return e;
    });
    const flying = spreadX(companions, pivot).radius;
    const fliers = spec.moves?.some(m => m.move === "fly") || spec.creatures.some(c => c.kind === "bird" || c.kind === "butterfly");
    const fly = Math.max(flying, fliers ? current.view.radius * 0.8 : 0);
    holder.scale.setScalar(was);
    flowerLeft = Math.min(inPivot.min, ...onFloor.map(e => e.min), -fly, -0.3) - 0.06;
    // Fliers circle at any height, so they keep their whole circle clear.
    flowerLeftAt = Array.from({ length: Math.max(profile.length, 1) }, (_, b) => Math.min(profile[b] ?? Infinity, fly ? -fly : Infinity));
    flowerRight = Math.max(inPivot.max, ...onFloor.map(e => e.max), fly, 0.3) + 0.06;
    // Figures standing in front (WALL-E, EVE) count in full; the flowers' own grass and leaves only as far as the scene's
    // designed reach, so a meadow's front blades don't push the camera back.
    flowerFront = THREE.MathUtils.clamp(Math.max(Math.min(inPivot.front, current.view.radius), ...onFloor.map(e => e.front)), 0, 2.5);
    bodyLeft = Math.min(inPivot.min, ...onFloor.map(e => e.min), -0.3); bodyRight = Math.max(inPivot.max, ...onFloor.map(e => e.max), 0.3);
    // An arrangement that gives its own outline (its shapes are made on the graphics card) is framed by that.
    if (current.frame) { bodyLeft = current.frame.minX; bodyRight = current.frame.maxX; }
    if (current.frame) { flowerLeft = current.frame.minX; flowerRight = current.frame.maxX; flowerFront = current.frame.front; flowerLeftAt = []; }
    // Photos shown the arrangement's own way are grown again in it, and moving between that and the usual collage
    // rebuilds them the other way.
    // Photos built around the flowers (or whose scene palette/style changed) are rebuilt to match the new flowers.
    const around = Boolean(collageInput && !current.memories && aroundFlowers(collageInput.layout));
    const themeChanged = Boolean(collageInput && !current.memories && JSON.stringify(collageTheme()) !== collageThemeKey);
    if (collageInput && (Boolean(current.memories) !== collageInside || (current.memories && !collage) || around || collageAround || themeChanged)) {
      buildCollage();
      if (around && collageStart !== null && motion) collageStart = boxNow() + 0.55;
      collage?.update(collageStart === null ? -1 : motion ? boxNow() - collageStart : 99, clock, camera);
    }
    applyCarvedLabel();
    frameGift();
    const canUntieBouquet = motion && gift === "roses" && spec.setting === "bouquet" && !spec.bare && !spec.popup && spec.wrapShape !== "lying" && !spec.surface;
    if (canUntieBouquet && current) {
      bouquetPhysics = createBouquetPhysics({
        root: current.group,
        pivot,
        camera,
        canvas,
        floor,
        onBurst: (origin, count, scale, mode = "around") => {
          const spray = burstSpray("petals", { colors: petalColors(latest), origin, floor, scale, spread: mode, count, seed: Math.floor(boxNow() * 1000) });
          scene.add(spray.object);
          sprays.push(spray);
        },
        onStateChange: next => {
          canvas.dataset.bouquetState = next;
          // Glide the camera down smoothly to showcase the fallen flowers on the studio floor (well above the prompt dock!),
          // and glide seamlessly back up when the bouquet re-ties!
          if (next === "untied") {
            Object.assign(viewTarget, {
              above: 0.18,
              distance: 7.4,
              elevation: 3.15,
              radius: 2.15,
              top: 1.65,
            });
          } else if (next === "retying" || next === "tied") {
            frameGift();
          }
          options.onBouquetState?.(next);
        },
        onHeldChange: holding => {
          canvas.dataset.holdingFlower = holding ? "true" : "false";
          options.onHoldingFlower?.(holding);
        },
        onPluckedPetalsChange: hasPlucked => {
          canvas.dataset.hasPluckedPetals = hasPlucked ? "true" : "false";
          options.onPluckedPetals?.(hasPlucked);
        },
      });
      if (bouquetPhysics) {
        canvas.dataset.bouquetState = "tied";
        canvas.dataset.holdingFlower = "false";
        canvas.dataset.hasPluckedPetals = "false";
        options.onBouquetState?.("tied");
        options.onHoldingFlower?.(false);
        options.onPluckedPetals?.(false);
      } else {
        delete canvas.dataset.bouquetState;
        delete canvas.dataset.holdingFlower;
        delete canvas.dataset.hasPluckedPetals;
        options.onBouquetState?.(null);
        options.onHoldingFlower?.(false);
        options.onPluckedPetals?.(false);
      }
    } else {
      delete canvas.dataset.bouquetState;
      delete canvas.dataset.holdingFlower;
      delete canvas.dataset.hasPluckedPetals;
      options.onBouquetState?.(null);
      options.onHoldingFlower?.(false);
      options.onPluckedPetals?.(false);
    }
    holdForShaders(true);
    canvas.setAttribute("aria-label", VIEW_LABEL);
  };
  // Shaders are compiled the first time a material is drawn, all at once, on the main thread: drawn straight away, a new
  // scene froze the page for a second or two (the grow-in was over before it showed, and the frame-rate watchdog took
  // the stall for a slow device). So the whole scene, hidden parts included (a bouquet inside a closed box, the pond's
  // bud), is compiled in the background first, and drawing waits for it (at most a few seconds).
  let holdPromise: Promise<void> = Promise.resolve();
  const holdForShaders = (waitAsync = false) => {
    const token = ++holdToken;
    holding = true;
    holdPromise = new Promise<void>(resolve => {
      const release = () => {
        if (token !== holdToken || !holding) { resolve(); return; }
        holding = false;
        last = 0;
        slowFrames.sum = 0; slowFrames.count = 0;
        renderer.shadowMap.needsUpdate = true;
        // Pre-warm GPU textures, VAOs & shadow map on frame 0 behind the loading veil so frame #1 has zero stutter!
        if (width > 0 && height > 0) {
          render();
          if (!motion) render();
        }
        resolve();
      };
      const finishAll = async () => {
        await finish.precompile();
        if (waitAsync && asyncLoads.length) {
          await Promise.race([
            Promise.allSettled(asyncLoads),
            new Promise<void>(done => setTimeout(done, 8500)),
          ]);
          // Compile shaders for async-mounted GLBs & Hero Oak behind the loading veil so they never hitch on frame 1!
          if (token === holdToken && !worldDisposed) {
            await finish.precompile();
          }
        }
      };
      finishAll().then(release, release);
      setTimeout(release, 9200);
    });
  };
  const setMood = (spec: FlowerSpec, immediate = false) => {
    const next = atmosphereFor(spec);
    const changedAir = next.air !== mood.air;
    mood = next;
    if (!changedAir) return;
    // (The new air comes in once its shader has compiled in the background; until then the old one stays.)
    const fresh = makeAir(mood.air, mood.airColor, hero), token = ++airToken;
    const swap = () => {
      if (token !== airToken) { fresh.dispose(); return; }
      airGroup.remove(air.points); air.dispose();
      air = fresh;
      airGroup.add(air.points);
      if (!motion) { air.update(0); render(); }
    };
    if (immediate) { swap(); return; }
    finish.precompile(fresh.points).then(swap, swap);
  };
  let airToken = 0;

  /* ---------- Photos beside the flowers ---------- */
  // The collage stands on the floor to the left of the flowers and turns with the scene, as one piece with them.
  const collageGroup = new THREE.Group();
  collageGroup.position.y = floor;
  scene.add(collageGroup);
  let collageBounds = new THREE.Box3(new THREE.Vector3(-1, 0, -0.5), new THREE.Vector3(1, 2, 0.5));
  let collageShape: [number, number][] = [], collageDepth = 0.5;
  let collage: CollageScene | null = null, collageKey = "", collageThemeKey = "", collageStart: number | null = null, collageInput: CollageInput | null = null, narrow = false;
  /** The photos live inside the arrangement (the moonlit pond's little flowers), not on a collage beside it. */
  let collageInside = false;
  /** The photos are built around the flowers (tucked in, or a halo), riding with them in their holder. */
  let collageAround = false;
  const collageTheme = (): CollageTheme => {
    const first = latest.flowers[0];
    const accentName = first ? colorFor(latest, first.kind, 0, first) : themeColor(latest);
    const accent = accentName ? toneFor(accentName, latest.shade, first?.kind ?? "rose").body : "#e07b97";
    const ribbon = latest.ribbon?.hex ?? accent;
    const style = latest.style === "toon" ? "toon" : latest.style === "watercolor" ? "watercolor" : latest.style === "painted" ? "painted" : "realistic";
    return { accent, ribbon, style, night: latest.sky === "night" };
  };
  // Only genuine wide outdoor landscapes trigger wide-scene front-inset collage placement — NEVER a bouquet, vase,
  // or box whose floor props (teddy bear, chocolate box, WALL-E, EVE) happened to widen the floor footprint!
  const isWideScene = () =>
    latest.count !== 1 && !latest.heartStems && (
      latest.setting === "meadow" ||
      latest.setting === "pond" ||
      latest.setting === "waterfall" ||
      latest.setting === "lanternhill"
    );
  /** Dedicated lower-center & side-curve window slots for `tucked` photos framed cleanly BELOW the kissing roses inside a living heart arch. */
  const heartBackSlots = (count: number): PhotoSlot[] => {
    if (count <= 1) {
      return [{ x: 0, y: 0.56, z: -0.34, tilt: 0, scale: 0.64, stick: 0.58 }];
    }
    if (count === 2) {
      return [
        { x: -0.30, y: 0.58, z: -0.36, tilt: 0.06, scale: 0.54, stick: 0.60 },
        { x: 0.30, y: 0.58, z: -0.36, tilt: -0.06, scale: 0.54, stick: 0.60 },
      ];
    }
    if (count === 3) {
      return [
        { x: -0.52, y: 0.64, z: -0.40, tilt: 0.08, scale: 0.48, stick: 0.66 },
        { x: 0, y: 0.50, z: -0.34, tilt: 0, scale: 0.50, stick: 0.52 },
        { x: 0.52, y: 0.64, z: -0.40, tilt: -0.08, scale: 0.48, stick: 0.66 },
      ];
    }
    if (count === 4) {
      // Nested cleanly in the wide open curves of the heart: bottom pair in the V, upper pair out under the left & right stem arches (ZERO rose-head overlap!)
      return [
        { x: -0.68, y: 0.78, z: -0.44, tilt: 0.09, scale: 0.44, stick: 0.80 },
        { x: -0.23, y: 0.46, z: -0.34, tilt: 0.04, scale: 0.45, stick: 0.48 },
        { x: 0.23, y: 0.46, z: -0.34, tilt: -0.04, scale: 0.45, stick: 0.48 },
        { x: 0.68, y: 0.78, z: -0.44, tilt: -0.09, scale: 0.44, stick: 0.80 },
      ];
    }
    const most = narrow ? 4 : 5;
    const perRow = count <= most ? count : Math.ceil(count / Math.ceil(count / most));
    const rows = Math.ceil(count / perRow);
    const scale = rows === 1 ? Math.max(0.40, 0.48 - (count - 4) * 0.03) : Math.max(0.34, 0.42 - (rows - 2) * 0.03);
    const cw = 0.62 * scale, ch = 0.74 * scale, spacing = cw * 1.18;
    return Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / perRow), k = i % perRow, inRow = Math.min(perRow, count - row * perRow);
      const u = inRow === 1 ? 0 : (k - (inRow - 1) / 2) / ((inRow - 1) / 2);
      // Push upper rows outward slightly so they clear the two kissing center blooms (|x| < 0.45, y > 0.90)
      const baseX = (k - (inRow - 1) / 2) * spacing;
      const spreadX = row > 0 && Math.abs(baseX) < 0.44 ? baseX + Math.sign(baseX || (k % 2 ? 1 : -1)) * 0.28 : baseX;
      const y = 0.44 + row * ch * 1.16 + Math.abs(u) * 0.08;
      return {
        x: spreadX,
        y,
        z: -0.40 - row * 0.14 - Math.abs(u) * 0.06,
        tilt: -u * 0.07,
        scale,
        stick: y + 0.04,
      };
    });
  };
  /** Builds the collage for the current screen shape (taller on a narrow one). */
  const buildCollage = () => {
    if (collage) { collage.object.removeFromParent(); collage.dispose(); collage = null; }
    collageInside = false; collageAround = false;
    if (!collageInput) return;
    if (current?.memories) { collage = current.memories(collageInput.photos, narrow); collageInside = true; return; }
    const theme = collageTheme();
    collageThemeKey = JSON.stringify(theme);
    if (aroundFlowers(collageInput.layout)) {
      // In the flowers' own holder, its floor on the scene's floor: it bobs, turns and grows with them, and rises out
      // of a gift box with them.
      const layout = collageInput.layout;
      const wide = isWideScene();
      // Tucked photos stand on stakes planted in the ground, clear of the flowers, the characters and whatever stands
      // on the floor: all read at full size (the flowers may be shrunk to nothing, waiting to grow in) and in the
      // photos' own space (floor at 0).
      const probe = new THREE.Object3D();
      probe.position.y = floor - holderY;
      holder.add(probe);
      const wasHolder = holder.scale.x, wasBlooms = current ? current.blooms.map(b => b.scale.x) : [];
      holder.scale.setScalar(1);
      current?.blooms.forEach(b => { if (typeof b.userData.scale === "number") b.scale.setScalar(b.userData.scale); });
      pivot.updateMatrixWorld(true);
      const isHolidayTree = latest.setting === "holidaytree";
      const isHeroTree = Boolean(latest.heroTree);
      const heroOakHandle = current?.group?.userData?.heroOak as { getPhotoAnchors?: (count: number) => { x: number; y: number; z: number; drop: number; yaw: number }[]; group?: THREE.Group } | undefined;
      const isBenchHalo = current?.surface === "bench" && layout === "halo" && placeGroundDrop > 0;
      const isBenchTucked = current?.surface === "bench" && layout === "tucked";
      try {
        if (latest.heartStems && layout === "tucked") {
          collage = createCollage(collageInput.photos, layout, {
            seed: collageInput.photos.length * 7 + collageInput.layout.length, narrow, theme,
            slots: heartBackSlots(collageInput.photos.length),
          });
        } else if (isHeroTree && (layout === "tucked" || latest.heroTree?.hangingPhotos) && heroOakHandle?.getPhotoAnchors) {
          // Hang Polaroids directly on twine cords from the Hero Oak's real lower boughs!
          const treeZ = heroOakHandle.group?.position.z ?? -0.45;
          const anchors = heroOakHandle.getPhotoAnchors(collageInput.photos.length).map(a => ({ ...a, z: a.z + treeZ }));
          collage = createCollage(collageInput.photos, "tucked", {
            seed: collageInput.photos.length * 7 + collageInput.layout.length, narrow, theme,
            treeAnchors: anchors,
          });
        } else {
          collage = createCollage(collageInput.photos, layout, {
            seed: collageInput.photos.length * 7 + collageInput.layout.length, narrow, theme,
            around: isHeroTree
              ? layout === "lanterns"
                ? { top: 5.6, left: -4.1, right: 4.1, front: 2.4, wide: false }
                : { top: 3.15, left: -2.05, right: 2.05, front: 1.55, wide: false }
              : isHolidayTree
              ? {
                  top: measuredTop > 0.2 ? measuredTop : 3.2,
                  left: -1.35,
                  right: 1.35,
                  front: 0.95,
                  wide: false,
                }
              : isBenchHalo
                ? {
                    // Plant both moon-gate plinth feet solidly on the grass outside the bench's ±2.3m legs and arch over the backrest!
                    top: Math.max(measuredTop, 1.48) + placeGroundDrop,
                    left: -2.42,
                    right: 2.42,
                    front: -0.25,
                    wide: false,
                  }
                : isBenchTucked
                  ? {
                      // Rise cleanly above the wooden bench backrest (y ≈ 1.32) with zero slat clipping
                      top: Math.max(measuredTop, 1.42),
                      left: Math.max(bodyLeft, -1.55),
                      right: Math.min(bodyRight, 1.55),
                      front: -0.18,
                      wide: false,
                    }
                  : latest.heartStems
                    ? {
                        top: Math.max(measuredTop, 2.15),
                        left: Math.min(bodyLeft - 0.18, -1.55),
                        right: Math.max(bodyRight + 0.18, 1.55),
                        front: -0.35,
                        wide: false,
                      }
                    : {
                        top: measuredTop > 0.2 ? measuredTop : 2.2,
                        left: wide ? Math.max(bodyLeft, -1.15) : bodyLeft,
                        right: wide ? Math.min(bodyRight, 1.15) : bodyRight,
                        front: flowerFront,
                        wide,
                      },
            ground: current && layout === "tucked" && !wide && !isHolidayTree && !latest.heartStems && !isBenchTucked
              ? groundProbe([current.group, companions, floorGroup, ...(pedestal.visible ? [pedestal] : [])], probe, isGround)
              : undefined,
          });
        }
      } finally {
        current?.blooms.forEach((b, i) => b.scale.setScalar(wasBlooms[i]));
        holder.scale.setScalar(wasHolder);
        holder.remove(probe);
        pivot.updateMatrixWorld(true);
      }
      collageFloorDrop = isBenchHalo ? placeGroundDrop : 0;
      collage.object.position.set(
        0,
        floor - holderY - collageFloorDrop,
        isBenchHalo ? -0.45 : isBenchTucked ? -0.22 : (isHeroTree && layout === "lanterns") ? 1.45 : (isHeroTree && layout === "halo") ? 1.15 : latest.heartStems && layout !== "tucked" ? -0.34 : 0,
      );
      holder.add(collage.object);
      collageAround = true;
      return;
    }
    collage = createCollage(collageInput.photos, collageInput.layout, { seed: collageInput.photos.length * 7 + collageInput.layout.length, narrow, theme });
    // Its own size and footprint, measured fully arrived (in its own space, before it's placed).
    collage.update(99, 0);
    collage.object.updateMatrixWorld(true);
    collageBounds = new THREE.Box3().setFromObject(collage.object);
    // Its right and left edges at each height (sampled from its real shape), for fitting it beside the flowers.
    collageShape = [];
    const p = new THREE.Vector3(), m = new THREE.Matrix4(), sphere = new THREE.Sphere();
    collage.object.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || mesh.userData?.noFrame) return;
      const geometry = mesh.geometry as THREE.BufferGeometry;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const many = mesh as THREE.InstancedMesh;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        for (let i = 0; i < many.count; i++) {
          many.getMatrixAt(i, m); sphere.copy(geometry.boundingSphere!).applyMatrix4(m.premultiply(many.matrixWorld));
          collageShape.push([sphere.center.x + sphere.radius, sphere.center.y], [sphere.center.x - sphere.radius, sphere.center.y]);
        }
        return;
      }
      const position = geometry.getAttribute("position");
      if (!position) return;
      const step = Math.max(1, Math.floor(position.count / 600));
      for (let i = 0; i < position.count; i += step) { p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld); collageShape.push([p.x, p.y]); }
    });
    // How deep it is (front to back), which turning it brings sideways.
    collageDepth = Math.max(Math.abs(collageBounds.min.z), Math.abs(collageBounds.max.z));
    collageGroup.add(collage.object);
  };
  /** Points the camera at the flowers, and the photos beside them when there are some. */
  /**
   * How far left and right (x, in `frame`'s own space) this reaches, and how far from the upright axis, from its real
   * shape: sampled points of every part, not the box around it (whose corners stand well beyond a round bouquet).
   */
  function spreadX(root: THREE.Object3D, frame: THREE.Object3D, onPoint?: (x: number, height: number, r: number) => void) {
    const into = frame.matrixWorld.clone().invert();
    let min = Infinity, max = -Infinity, front = -Infinity, radius = 0;
    const p = new THREE.Vector3(), w = new THREE.Vector3(), m = new THREE.Matrix4(), world = new THREE.Matrix4(), sphere = new THREE.Sphere();
    const take = (x: number, z: number, height: number, r = 0) => {
      min = Math.min(min, x - r); max = Math.max(max, x + r); front = Math.max(front, z + r); radius = Math.max(radius, Math.hypot(x, z) + r);
      onPoint?.(x, height, r);
    };
    root.updateMatrixWorld(true);
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || mesh.userData?.noFrame) return;
      const geometry = mesh.geometry as THREE.BufferGeometry;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const many = mesh as THREE.InstancedMesh;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        for (let i = 0; i < many.count; i++) {
          many.getMatrixAt(i, world);
          world.premultiply(many.matrixWorld);
          sphere.copy(geometry.boundingSphere!).applyMatrix4(world);
          const height = sphere.center.y - floor;
          sphere.applyMatrix4(into);
          take(sphere.center.x, sphere.center.z, height, sphere.radius);
        }
        return;
      }
      const position = geometry.getAttribute("position");
      if (!position) return;
      m.multiplyMatrices(into, mesh.matrixWorld);
      const step = Math.max(1, Math.floor(position.count / 1500));
      for (let i = 0; i < position.count; i += step) {
        w.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        p.copy(w).applyMatrix4(into);
        take(p.x, p.z, w.y - floor);
      }
    });
    return Number.isFinite(min) ? { min, max, front, radius } : { min: 0, max: 0, front: 0, radius: 0 };
  }
  /**
   * The flowers' left edge at each height above the floor, in steps of BAND: a bouquet is narrow at its stems and wide
   * at its top, so photos standing low can tuck in close beneath it without touching it.
   */
  const BAND = 0.12;
  let flowerLeftAt: number[] = [];
  const leftAt = (list: number[], height: number) => list[Math.max(0, Math.floor(height / BAND))] ?? Infinity;
  /** Where the collage stands in the scene's turning frame: it turns with the flowers, like everything else. */
  const collageAt = { x: -2, z: 0, turn: 0 };
  const placeCollage = () => {
    const r = pivot.rotation.y, c = Math.cos(r), s = Math.sin(r);
    collageGroup.position.set(collageAt.x * c + collageAt.z * s + carry.x, floor - collageFloorDrop, -collageAt.x * s + collageAt.z * c + carry.z);
    collageGroup.rotation.y = r + collageAt.turn;
  };
  function frameGift() {
    if (!current) return;
    Object.assign(viewTarget, current.view, { top: measuredTop, shift: 0, minX: flowerLeft, maxX: flowerRight, front: flowerFront, stand: current.frame ? 0 : castTall });
    // Cats and blocky people standing out on the lawn (beside a pond, or big ones): the picture widens to take them in.
    if (!current.frame && castReach * 1.06 > viewTarget.radius) viewTarget.radius = castReach * 1.06;
    petalArea.radius = current.view.radius * 0.95;
    const beside = Boolean(collage) && !collageInside && !collageAround;
    petalsAvoidLeft = beside;
    // The pink side light moves to the right when photos stand on the left, so it never glares on them.
    kicker.position.x = beside ? 2.5 : -2.5;
    if (!collage) { collageFloorDrop = 0; return; }
    // Photos inside the arrangement: the camera takes in as far as they reach.
    if (collage.frame) {
      const f = collage.frame;
      const fTop = Math.max(measuredTop, f.top - collageFloorDrop);
      Object.assign(viewTarget, {
        minX: Math.min(flowerLeft, f.minX), maxX: Math.max(flowerRight, f.maxX), front: Math.max(flowerFront, f.front),
        top: fTop,
        above: current.surface === "bench" ? Math.max(current.view.above, fTop * 0.42) : viewTarget.above,
        radius: Math.max(current.view.radius, ((f.maxX - f.minX) / 2) * 1.04),
      });
      return;
    }
    collageFloorDrop = 0;
    // Garden bench: the bouquet lies on the raised seat (y = floor), while the meadow lawn sits placeGroundDrop (1.1m) below.
    // Plant any side photo display SOLIDLY ON THE GRASS beside the bench's left edge (x < -2.35), NEVER floating at seat height!
    if (current.surface === "bench") {
      collageFloorDrop = placeGroundDrop;
      const photoCount = collageInput?.photos.length ?? 4;
      const tall = narrow
        ? Math.min(2.25, 1.95 + (photoCount >= 8 ? 0.25 : 0))
        : Math.min(2.95, 2.45 + (photoCount >= 8 ? 0.38 : 0));
      const maxW = narrow ? 2.15 : 3.25;
      const size = Math.min(tall / collage.height, maxW / collage.width);
      const turn = narrow ? 0.12 : 0.18;
      collageGroup.scale.setScalar(size);
      const h = collage.height * size;
      const halfW = (collage.width * size) / 2;
      const benchLeft = Math.min(flowerLeft, -2.36);
      const benchRight = Math.max(flowerRight, 2.36);
      const x = benchLeft - halfW - (narrow ? 0.22 : 0.34);
      const z = narrow ? 0.22 : 0.14;
      Object.assign(collageAt, { x, z, turn });
      placeCollage();
      const minX = x - halfW - 0.18;
      const maxX = benchRight + 0.12;
      const topAboveSeat = Math.max(measuredTop, 1.48, h - collageFloorDrop);
      Object.assign(viewTarget, {
        shift: (maxX + minX) * 0.48,
        minX, maxX,
        front: Math.max(flowerFront, z + collageDepth * size + 0.45),
        radius: Math.max(current.view.radius, ((maxX - minX) / 2) * (narrow ? 1.02 : 0.96)),
        top: topAboveSeat,
        above: Math.max(0.45, (topAboveSeat - collageFloorDrop * 0.45) * 0.45),
      });
      return;
    }
    // Heart-bending flowers with side layouts (Heart of photos, Fairy-light string, Scrapbook board):
    // Stand the photo display cleanly BESIDE the living rose heart (never hidden behind the kissing rose heads!).
    if (latest.heartStems) {
      const photoCount = collageInput?.photos.length ?? 4;
      const heartH = Math.max(measuredTop, 2.0);
      const tall = Math.min(heartH * (photoCount <= 2 ? 0.82 : 0.95), narrow ? 1.85 : 2.35);
      const maxW = narrow ? 1.85 : photoCount <= 2 ? 1.85 : 2.65;
      const size = Math.min(tall / collage.height, maxW / collage.width);
      const turn = narrow ? 0.16 : 0.22;
      collageGroup.scale.setScalar(size);
      const h = collage.height * size;
      const halfW = (collage.width * size) / 2;
      const heartLeft = Math.min(flowerLeft, bodyLeft, -1.35);
      const x = heartLeft - halfW - (narrow ? 0.22 : 0.34);
      const z = narrow ? 0.12 : 0.08;
      Object.assign(collageAt, { x, z, turn });
      placeCollage();
      const minX = x - halfW - 0.16;
      const maxX = Math.max(flowerRight, bodyRight, 1.35);
      Object.assign(viewTarget, {
        shift: (maxX + minX) * 0.48,
        minX, maxX,
        front: Math.max(flowerFront, z + collageDepth * size + 0.35),
        radius: Math.max(current.view.radius, ((maxX - minX) / 2) * (narrow ? 1.05 : 1.02)),
        top: Math.max(measuredTop, h),
        above: Math.max(current.view.above, h * 0.48),
      });
      return;
    }
    // Giant Oak / Sakura Tree scenes with side photo layouts (Heart of photos, Fairy-light string, Scrapbook board):
    // Stand the photo display cleanly on the flower meadow beside the oak trunk, sized so every photo is crisp & clear!
    if (latest.heroTree) {
      const photoCount = collageInput?.photos.length ?? 4;
      const tall = narrow
        ? Math.min(3.0, 2.55 + (photoCount >= 8 ? 0.35 : 0))
        : Math.min(3.6, 3.05 + (photoCount >= 8 ? 0.45 : 0));
      const maxW = narrow ? 2.6 : 3.6;
      const size = Math.min(tall / collage.height, maxW / collage.width);
      const turn = narrow ? 0.16 : 0.24;
      collageGroup.scale.setScalar(size);
      const h = collage.height * size;
      const halfW = (collage.width * size) / 2;
      const x = -2.35 - halfW;
      const z = narrow ? 0.95 : 0.72;
      Object.assign(collageAt, { x, z, turn });
      placeCollage();
      const minX = x - halfW - 0.25;
      const maxX = Math.max(flowerRight, 4.1);
      Object.assign(viewTarget, {
        shift: (maxX + minX) * 0.42,
        minX, maxX,
        front: Math.max(flowerFront, z + collageDepth * size + 0.5),
        radius: Math.max(current.view.radius, ((maxX - minX) / 2) * (narrow ? 1.02 : 0.98)),
        top: Math.max(measuredTop, h),
      });
      return;
    }
    // Christmas Tree / Snowy Village / Diorama scenes: stand the collage cleanly BESIDE the tree on the snowy plaza,
    // scaled proportionally to photo count & tree height so BOTH the tree (with Santa/presents) and every photo shine!
    const isTreeOrDiorama = latest.setting === "holidaytree" || latest.setting === "diorama" || latest.setting === "christmas";
    if (isTreeOrDiorama) {
      const photoCount = collageInput?.photos.length ?? 4;
      const countHeightRatio = photoCount <= 2 ? 0.56 : photoCount <= 4 ? 0.66 : 0.74;
      const treeH = Math.max(measuredTop, 2.8);
      const tall = narrow
        ? Math.min(treeH * (photoCount <= 2 ? 0.44 : 0.50), 1.48)
        : Math.min(treeH * countHeightRatio, 2.65);
      const maxW = narrow ? 1.42 : photoCount <= 2 ? 1.75 : 2.55;
      const size = Math.min(tall / collage.height, maxW / collage.width);
      const turn = narrow ? 0.16 : 0.24;
      collageGroup.scale.setScalar(size);
      const h = collage.height * size;
      const halfW = (collage.width * size) / 2;
      // Clear the tree's lower boughs, gift boxes, AND any floor props on the left (in unrotated local floorGroup space!).
      const propLeftReach = Math.max(0, -Math.min(0, ...floorGroup.children.map(o => spreadX(o, floorGroup).min)));
      const treeClear = Math.max(
        latest.setting === "holidaytree" ? (narrow ? 0.88 : 1.38) : (narrow ? 0.78 : 1.2),
        Math.min(narrow ? 1.15 : 1.95, propLeftReach + 0.14),
      );
      const x = narrow
        ? -(treeClear + halfW * 0.58)
        : -(treeClear + halfW * 0.96 + 0.28);
      const z = narrow ? 0.84 : 0.42;
      Object.assign(collageAt, { x, z, turn });
      placeCollage();
      const minX = Math.min(flowerLeft * 0.85, x - halfW - 0.14);
      const maxX = Math.max(flowerRight * 0.85, treeClear + 0.35);
      // On narrow portrait phones inside a Christmas village, cap camera pull-back so it NEVER clips through a front chalet roof!
      const nextRadius = narrow
        ? Math.min(Math.max(current.view.radius, ((maxX - minX) / 2) * 0.92), current.view.radius * 1.08)
        : Math.max(current.view.radius, ((maxX - minX) / 2) * 0.96);
      const nextShift = narrow
        ? THREE.MathUtils.clamp((maxX + minX) * 0.24, -0.45, 0.45)
        : (maxX + minX) * 0.42;
      Object.assign(viewTarget, {
        shift: nextShift,
        minX, maxX,
        front: Math.max(flowerFront, z + collageDepth * size + 0.3),
        radius: nextRadius,
        top: Math.max(measuredTop, h),
        above: Math.max(current.view.above, h * 0.48),
      });
      return;
    }
    // Wide outdoor scenes (meadows, multi-dandelion fields, ponds, waterfalls): place the grouped collage cleanly
    // beside/in front of the wide blooms, proportioned to photo count & flower height so blooms stay the star!
    if (isWideScene()) {
      const photoCount = collageInput?.photos.length ?? 4;
      const countScale = photoCount <= 2 ? 0.72 : photoCount <= 4 ? 0.82 : 0.90;
      const tall = Math.min(Math.max(measuredTop * 0.88, 1.45), 2.1) * countScale;
      const size = Math.min((tall * (narrow ? 0.82 : 0.9)) / collage.height, (narrow ? 1.75 : 2.45) / collage.width);
      const turn = narrow ? 0.12 : 0.18;
      collageGroup.scale.setScalar(size);
      const h = collage.height * size;
      const halfW = (collage.width * size) / 2;
      const z = Math.max(0.5, Math.min(flowerFront * 0.42 + 0.36, 1.15));
      // Clear any left-side floor prop (teddy bear, chocolates, robots) in wide meadows/ponds/waterfalls too!
      const widePropLeft = Math.max(0, -Math.min(0, ...floorGroup.children.map(o => spreadX(o, floorGroup).min)));
      const x = -(Math.max(Math.min(1.25, Math.max(0.65, (flowerRight - flowerLeft) * 0.22)), widePropLeft + 0.18) + halfW * 0.56);
      Object.assign(collageAt, { x, z, turn });
      placeCollage();
      const minX = Math.min(flowerLeft * 0.88, x - halfW - 0.15);
      const maxX = Math.max(flowerRight * 0.88, x + halfW + 0.15);
      Object.assign(viewTarget, {
        shift: (maxX + minX) * 0.32,
        minX, maxX,
        front: Math.max(flowerFront, z + collageDepth * size + 0.35),
        radius: Math.max(current.view.radius, ((maxX - minX) / 2) * 0.96),
        top: Math.max(measuredTop, h),
        above: Math.max(current.view.above, h * 0.48),
      });
      return;
    }
    // Beside the flowers, level with them and turned a little toward the viewer, as tall as they are. It's fitted to
    // the flowers' real outline height by height: low photos tuck in under a bouquet's wide top, right up to its stems,
    // with a small gap everywhere, and it turns with the flowers, so nothing ever touches however it's turned.
    const tall = Math.max(measuredTop, 2.4);
    // A little taller than the flowers on a wide screen, so the photos fill the space beside them.
    const size = Math.min((tall * (narrow ? 1 : 1.18)) / collage.height, (narrow ? 2.8 : 5.4) / collage.width);
    const turn = narrow ? 0.1 : 0.18;
    collageGroup.scale.setScalar(size);
    const cos = Math.cos(turn), sin = Math.sin(turn), gap = 0.24, h = collage.height * size;
    // The collage's right edge at each height (turned and scaled), and its overall left edge.
    let reachRight: number[] = [], leftmost = Infinity;
    for (const [x, height] of collageShape) {
      const xr = x * cos + collageDepth * sin;
      const turned = { x: x * size * cos, at: height * size };
      leftmost = Math.min(leftmost, turned.x - Math.abs(collageDepth * sin * size));
      const b = Math.max(0, Math.floor(turned.at / BAND));
      reachRight[b] = Math.max(reachRight[b] ?? -Infinity, xr * size);
    }
    reachRight = reachRight.map(v => v ?? -Infinity);
    let x = Infinity;
    reachRight.forEach((right, b) => { if (Number.isFinite(right)) x = Math.min(x, leftAt(flowerLeftAt, (b + 0.5) * BAND) - gap - right); });
    // Never further in than partway under the bouquet: the photos sit beside it, not beneath it.
    const furthest = Math.max(...reachRight.filter(Number.isFinite));
    x = Math.min(Number.isFinite(x) ? x : flowerLeft - gap - furthest, flowerLeft * 0.12 - furthest);
    // On a picnic blanket (4.6m wide, groundDrop 0.07m), plant any collage standing off the blanket solidly onto the grass!
    if (placeGroundDrop > 0 && current.surface === "picnic" && x < -2.1) collageFloorDrop = placeGroundDrop;
    Object.assign(collageAt, { x, z: narrow ? 0.05 : 0.12, turn });
    placeCollage();
    const left = -(x + leftmost), right = flowerRight;
    Object.assign(viewTarget, {
      shift: (right - left) / 2,
      minX: -left, maxX: right,
      radius: (left + right) / 2 * 1.05,
      top: Math.max(measuredTop, h),
      // Aimed at least halfway up the photos, so a tall collage beside something short (WALL-E and EVE) isn't cut off.
      above: Math.max(current.view.above, h * 0.5),
    });
  }
  const setCollage = (input: CollageInput | null) => {
    const key = input && input.photos.length ? JSON.stringify(input) : "";
    if (key === collageKey) return;
    collageKey = key;
    // The same photos again (only a caption changed) don't arrive all over again.
    const samePhotos = Boolean(collageInput && input && collageInput.layout === input.layout && collageInput.photos.map(p => p.url).join() === input.photos.map(p => p.url).join());
    collageInput = input && key ? input : null;
    buildCollage();
    if (collage) {
      // A gift still in its box shows its photos once it opens; otherwise they arrive now.
      if (!samePhotos) collageStart = unboxing !== null && unboxing.openedAt === null ? null : boxNow() + 0.2;
      collage.update(collageStart === null ? -1 : motion ? boxNow() - collageStart : 99, clock, camera);
    }
    frameGift();
    if (!motion) { Object.assign(view, viewTarget); placeCamera(); render(); }
  };

  /* ---------- The gift's arrival: a box that pops open, and bursts, only when the description asks ---------- */
  const tapToOpen = options.opening === "tap";
  const boxGroup = new THREE.Group();
  boxGroup.position.y = floor;
  scene.add(boxGroup);
  let unboxing: { box: GiftBox; since: number; openedAt: number | null; autoAt: number; burst: boolean; held: Spray[] } | null = null;
  /** The pop-up book opening: like a box's, and everything standing on its floor waits hidden until it has opened. */
  let booking: { since: number; openedAt: number | null; autoAt: number; burst: boolean; hidden: THREE.Object3D[] } | null = null;
  let sprays: Spray[] = [];
  let burstAt = -1; // when a gift that blooms in (no box) throws its burst; -1 when none is waiting
  let budAt = -1; // when a flower waiting as a bud opens by itself; -1 when none is waiting
  // The box's own clock: it moves on with each frame, by at most a frame's worth (dt is capped), so when a frame is
  // slow (the new flowers' first draw) the drop-in and the opening carry on from where they were instead of skipping.
  let boxClock = 0;
  const boxNow = () => boxClock;
  // As a box opens, the camera pulls back from the box to the whole gift along one smooth curve: starting gently,
  // ahead of the flowers as they rise, and settling without a jolt.
  const PULL_BACK = 1.15;
  let pull: { from: Partial<typeof view>; at: number } | null = null;
  const clearSprays = () => { for (const s of sprays) { scene.remove(s.object); s.dispose(); } sprays = []; };
  const dropSprays = (gone: Spray[]) => {
    for (const s of gone) { scene.remove(s.object); s.dispose(); }
    sprays = sprays.filter(s => !gone.includes(s));
  };
  const clearBox = () => {
    if (!unboxing) return;
    if (!unboxing.burst) dropSprays(unboxing.held); // never let go
    boxGroup.remove(unboxing.box.object); unboxing.box.dispose(); unboxing = null;
  };
  /** Where a box's burst flies out from: just inside its mouth. */
  const mouthOf = (box: GiftBox) => box.object.getWorldPosition(new THREE.Vector3()).setY(floor + box.height * 0.95);
  /**
   * Throws the gift's bursts: up out of the box's mouth, or all around the flowers as they bloom in. `held`: made now
   * but kept waiting (a box's, let go when its lid pops).
   */
  const fireBursts = (spec: FlowerSpec, fromBox: GiftBox | null, held = false) => {
    const kinds = spec.bursts ?? [];
    if (!kinds.length) return [];
    const share = (kinds.length > 1 ? 0.65 : 1) * (coarse ? 0.7 : 1);
    const origin = fromBox ? mouthOf(fromBox) : new THREE.Vector3(0, floor + measuredTop * 0.62, 0.45);
    const scale = fromBox ? THREE.MathUtils.clamp(fromBox.width / 1.4, 0.8, 1.4) : 1;
    return kinds.map((kind, i) => {
      const tint = (spec.burstTints ?? []).filter(t => t.burst === kind).map(t => t.hex);
      const spray = burstSpray(kind, { colors: petalColors(spec), tint, origin, floor, scale, spread: fromBox ? "up" : "around", count: Math.round(burstCounts[kind] * share), seed: spec.seed + i * 31, held });
      scene.add(spray.object); sprays.push(spray);
      return spray;
    });
  };
  /** Hides the gift inside a new box that drops in and waits to be opened (tapped, or by itself after a while). */
  const packBox = (spec: FlowerSpec) => {
    clearBox();
    if (!current) return;
    // Whatever stands on the floor beside the gift (WALL-E and EVE, frogs): the box is sized and set back to stand
    // clear of all of it. Models still loading count by the room they're given.
    floorGroup.updateMatrixWorld(true);
    const around: Footprint[] = floorGroup.children.flatMap(o => {
      const bounds = new THREE.Box3().setFromObject(o);
      if (bounds.isEmpty()) return (o.userData.footprint as Footprint[] | undefined)?.map(f => ({ ...f, x: f.x + o.position.x, z: f.z + o.position.z })) ?? [{ x: o.position.x, z: o.position.z, r: 0.4 }];
      const center = floorGroup.worldToLocal(bounds.getCenter(new THREE.Vector3())), size = bounds.getSize(new THREE.Vector3());
      return [{ x: center.x, z: center.z, r: Math.max(size.x, size.z) / 2 }];
    });
    const place = fitBox(THREE.MathUtils.clamp(current.view.radius, 1.1, 1.9), around);
    const ground = !spec.bare && ["pond", "meadow", "waterfall"].includes(spec.setting);
    const box = giftBox(place.width, boxLook(spec), ground);
    box.object.position.z = place.z;
    boxGroup.add(box.object);
    const since = boxNow();
    pull = null;
    // Its burst is made now, while the box drops in, so the moment the lid pops has nothing new to build.
    unboxing = { box, since, openedAt: null, autoAt: since + LANDING + (tapToOpen ? 7 : 0.9), burst: false, held: fireBursts(spec, box, true) };
    holder.scale.setScalar(0.001);
    current.blooms.forEach(b => { b.userData.scale ??= b.scale.x; b.scale.setScalar(0.001); });
    // Close in on the box while it waits; the camera eases back out to the whole gift as it opens.
    Object.assign(viewTarget, { above: box.height * 0.5, distance: Math.max(4.8, box.width * 3.5), elevation: 0.85, radius: box.width * 1.05, top: box.height * 1.32, shift: 0, stand: 0 });
    if (collage) collageStart = null; // the photos wait for the box too
    box.pose(null, 0);
  };
  /** Shuts the pop-up book, everything in it hidden, to wait (tapped, or by itself after a while) and open again. */
  const packBook = () => {
    clearBox();
    if (!book || !current) return;
    const since = boxNow();
    pull = null;
    booking = { since, openedAt: null, autoAt: since + LANDING + (tapToOpen ? 7 : 0.9), burst: false, hidden: [...floorGroup.children] };
    page.from = page.to = 0; page.since = -Infinity; // (shut, it opens at its first room again)
    options.onPages?.(null);
    holder.scale.setScalar(0.001);
    current.blooms.forEach(b => { b.userData.scale ??= b.scale.x; b.scale.setScalar(0.001); });
    booking.hidden.forEach(o => { o.userData.bookScale ??= o.scale.x; o.scale.setScalar(0.001); });
    book.pose(null, 0);
    // Close in on the shut book while it waits; the camera eases back out to the whole room as it opens.
    const c = book.closed;
    Object.assign(viewTarget, { above: c.height * 0.5, distance: 4, elevation: 0, radius: c.width * 0.72, top: c.height * 1.15, shift: 0, minX: -c.width * 0.66, maxX: c.width * 0.66, front: 0.5, stand: 0 });
    if (collage) collageStart = null;
  };
  /** How far round the open book has turned (in rooms, counted on round; part way between two mid-turn). */
  const pageNow = () => {
    const q = (boxNow() - page.since) / page.length;
    return q >= 1 || !motion ? page.to : page.from + (page.to - page.from) * smoother(Math.max(0, q));
  };
  /** The room the book is turning to (or has turned to). */
  const facingRoom = () => { const n = book?.rooms ?? 1; return ((Math.round(page.to) % n) + n) % n; };
  /** Frames a room of the book as it comes round to the viewer: the camera eases over as the book turns. */
  const frameRoom = (r: number) => {
    if (!book || !current) return;
    const f = book.frames[r] ?? book.frame;
    current.frame = { top: f.top - f.back * 0.3, minX: f.minX, maxX: f.maxX, front: f.front * 1.08 };
    flowerLeft = bodyLeft = f.minX; flowerRight = bodyRight = f.maxX; flowerFront = current.frame.front; flowerLeftAt = [];
    viewTarget.top = measuredTop = current.frame.top;
    frameGift();
  };
  /**
   * Turns the open book round its spine to its next room: on round and round when it opens all the way, otherwise back
   * to the first after the last. False when there's nothing to turn (or it's still opening).
   */
  const turnPage = () => {
    if (!book || book.rooms < 2 || booking || phase !== "idle" || !current) return false;
    const n = book.rooms, from = pageNow();
    const next = n === 4 ? Math.round(page.to) + 1 : (facingRoom() + 1) % n;
    page.from = from; page.to = next; page.since = boxNow();
    page.length = 0.6 + 0.4 * Math.abs(next - from);
    frameRoom(facingRoom());
    options.onPages?.({ count: n, at: facingRoom() });
    if (!motion) { Object.assign(view, viewTarget); settleStill(); }
    return true;
  };
  /** Where the turning groups sit with the book turned (on the floor, from the middle of the room facing the viewer). */
  const carry = { x: 0, z: 0 };
  /**
   * Turns everything that turns with the scene: by the view's own turn (`turn`, about the middle of the room facing the
   * viewer) after the book's turn round its spine. Only the rooms in sight are shown, and a room's part grows up out of
   * its floor as the room comes round (from nothing, so it's never seen standing behind a wall).
   */
  const carousel = (turn: number) => {
    const n = book ? book.rooms : 1, at = n > 1 ? pageNow() : 0;
    const phi = (-at * Math.PI) / 2, D = n > 1 ? book!.spine : 0;
    const X = D * Math.sin(phi), Z = D * Math.cos(phi) - D, c = Math.cos(turn), s = Math.sin(turn);
    carry.x = X * c + Z * s; carry.z = -X * s + Z * c;
    for (const g of [pivot, floorGroup, placeGroup, petalGroup, boxGroup, sectionGroup]) { g.rotation.y = turn + phi; g.position.x = carry.x; g.position.z = carry.z; }
    if (n < 2 || !motion) { pivot.visible = floorGroup.visible = petalGroup.visible = true; return; }
    const inSight = new Set<number>();
    for (let k = Math.floor(Math.min(at, page.to) + 1e-3); k <= Math.ceil(Math.max(at, page.to) - 1e-3); k++) inSight.add(((k % n) + n) % n);
    pivot.visible = floorGroup.visible = petalGroup.visible = inSight.has(0);
    const arriving = facingRoom(), grow = (boxNow() - page.since - page.length * 0.5) / 0.7;
    for (let r = 1; r < n; r++) {
      const stand = sections[r];
      if (!stand) continue;
      // (Shut, every part waits shrunk to nothing, so it's compiled and has cast a shadow before it's seen; once the book is
      // open, a room out of sight isn't drawn at all.)
      if (r === arriving) { stand.visible = true; stand.scale.setScalar(Math.max(1e-4, (stand.userData.size as number) * easeOutCubic(grow))); }
      else if (!inSight.has(r)) { stand.scale.setScalar(1e-4); stand.visible = !!booking; }
      else stand.visible = true;
    }
  };
  const openBox = () => {
    if (booking && booking.openedAt === null && current) {
      if (boxNow() - booking.since < LANDING) { booking.autoAt = booking.since + LANDING; return; }
      booking.openedAt = boxNow();
      pull = { from: { above: view.above, distance: view.distance, elevation: view.elevation, radius: view.radius, top: view.top, shift: view.shift, minX: view.minX, maxX: view.maxX, front: view.front }, at: boxNow() };
      frameGift();
      if (collage) collageStart = boxNow() + (book?.end ?? 2.4);
      options.onOpened?.();
      return;
    }
    // The open book turns to its next room.
    if (!booking && turnPage()) return;
    // A flower that waits as a bud opens now (on the next frame).
    if (!unboxing && budAt > 0 && current?.bloom?.waiting()) { budAt = boxNow(); return; }
    if (!unboxing || unboxing.openedAt !== null || !current) return;
    // Tapped while it's still dropping in: it opens the moment it lands, rather than jumping to the floor.
    if (boxNow() - unboxing.since < LANDING) { unboxing.autoAt = unboxing.since + LANDING; return; }
    unboxing.openedAt = boxNow();
    pull = { from: { above: view.above, distance: view.distance, elevation: view.elevation, radius: view.radius, top: view.top, shift: view.shift }, at: boxNow() };
    frameGift();
    // The photos arrive once the box has folded away, so nothing of the box ever meets them.
    if (collage) collageStart = boxNow() + (unboxing?.box.end ?? 2.25);
    options.onOpened?.();
  };
  /** How a freshly grown gift arrives: in a box, blooming in with a burst, or (without motion) simply there. */
  const arrive = (spec: FlowerSpec): "box" | "bloom" | "still" => {
    clearBox(); burstAt = -1; pull = null; budAt = -1; booking = null;
    if (!motion || gift !== "roses") { book?.pose(99, 99); if (book && book.rooms > 1) options.onPages?.({ count: book.rooms, at: 0 }); return "still"; }
    if (spec.popup && book) { packBook(); return "box"; }
    // A bud waits to be tapped open (the reveal), or opens by itself after a moment (previews).
    if (current?.bloom) budAt = boxNow() + (tapToOpen ? 7 : 0.9);
    if (spec.unbox) { packBox(spec); return "box"; }
    if (spec.bursts?.length) burstAt = boxNow() + 0.15;
    return "bloom";
  };
  /** Each frame of an opening: the box's pose, the burst, and the gift growing up out of it. */
  const stepBox = (now: number) => {
    if (booking && book && current) {
      const opening = book;
      if (booking.openedAt === null && now >= booking.autoAt) openBox();
      const open = booking.openedAt === null ? null : now - booking.openedAt;
      opening.pose(open, now - booking.since);
      if (open === null) { holder.scale.setScalar(0.001); return; }
      // The flowers grow up out of the paper floor once it lies flat, then whatever stands with them, one by one.
      const grow = (open - opening.growAt) / OPENING.growFor;
      holder.scale.setScalar(Math.max(0.001, springOut(grow)));
      const bloomAt = (i: number) => (open - opening.growAt - 0.1 - i * 0.04) / 0.8;
      current.blooms.forEach((b, i) => b.scale.setScalar(Math.max(0.001, (b.userData.scale as number) * springOut(bloomAt(i)))));
      const standAt = (i: number) => (open - opening.growAt - 0.25 - i * 0.12) / 0.7;
      booking.hidden.forEach((o, i) => o.scale.setScalar(Math.max(0.001, (o.userData.bookScale as number) * springOut(standAt(i)))));
      if (!booking.burst && open >= opening.growAt) { booking.burst = true; fireBursts(latest, null); }
      if (open >= opening.end && grow >= 1 && bloomAt(current.blooms.length - 1) >= 1 && standAt(booking.hidden.length - 1) >= 1) {
        holder.scale.setScalar(1);
        current.blooms.forEach(b => b.scale.setScalar(b.userData.scale as number));
        booking.hidden.forEach(o => o.scale.setScalar(o.userData.bookScale as number));
        opening.pose(99, 99);
        booking = null;
        if (opening.rooms > 1) options.onPages?.({ count: opening.rooms, at: 0 });
      }
      return;
    }
    if (!unboxing || !current) return;
    if (unboxing.openedAt === null && now >= unboxing.autoAt) openBox();
    const open = unboxing.openedAt === null ? null : now - unboxing.openedAt;
    unboxing.box.pose(open, now - unboxing.since);
    if (open === null) { holder.scale.setScalar(0.001); return; }
    if (!unboxing.burst && open >= OPENING.burstAt) { unboxing.burst = true; const from = mouthOf(unboxing.box); unboxing.held.forEach(s => s.launch(from)); }
    const grow = (open - OPENING.growAt) / OPENING.growFor;
    holder.scale.setScalar(Math.max(0.001, springOut(grow)));
    holder.position.y = holderY - (1 - easeOutCubic(grow)) * unboxing.box.height * 0.55;
    const bloomAt = (i: number) => (open - OPENING.growAt - 0.1 - i * 0.04) / 0.8;
    current.blooms.forEach((b, i) => b.scale.setScalar(Math.max(0.001, (b.userData.scale as number) * springOut(bloomAt(i)))));
    if (open >= Math.max(unboxing.box.end, OPENING.growAt + OPENING.growFor) && bloomAt(current.blooms.length - 1) >= 1) {
      holder.position.y = holderY; holder.scale.setScalar(1);
      current.blooms.forEach(b => b.scale.setScalar(b.userData.scale as number));
      clearBox();
    }
  };

  // The arrival when the description changes (or a burst is replayed): the old gift folds away with whatever stands
  // beside it, then the new one grows up in its place, its flowers opening one by one and what stands with it following.
  // Timed by the scene's own clock (at most a frame's worth each frame), so a slow frame never skips any of it, and eased
  // to rest without overshooting: nothing swells past its size and shrinks back.
  const FOLD = 0.35, GROW = 0.75;
  /** Sets an object to `k` of its own size (kept the first time it's scaled). */
  const sizeTo = (o: THREE.Object3D, key: "restScale" | "foldScale", k: number) => {
    const own = (o.userData[key] ??= o.scale.clone()) as THREE.Vector3;
    o.scale.copy(own).multiplyScalar(Math.max(0.001, k));
  };
  /** `fresh`: a newly built gift, at its full size now (a replay keeps the sizes it measured the first time). */
  const growIn = (fresh: boolean) => {
    if (!current) return;
    const isPapercraft = latest.setting === "diorama" && !!latest.diorama?.startsWith("papercraft");
    const lockedStrokes = latest.style === "vangogh";
    holder.scale.setScalar(isPapercraft ? 1 : 0.001);
    current.blooms.forEach(b => {
      if (fresh || b.userData.scale === undefined) b.userData.scale = b.scale.x;
      b.scale.setScalar(lockedStrokes ? (b.userData.scale as number) : 0.001);
    });
    standing = [...floorGroup.children];
    standing.forEach(o => { if (fresh) delete o.userData.restScale; sizeTo(o, "restScale", 0); });
    phase = "in"; phaseStart = boxNow();
  };
  specKey = JSON.stringify(options.spec);
  show(options.spec);
  // A gift that bursts as it appears blooms in from nothing, as it does when the description changes.
  const grown = current as Arrangement | null; // set by show()
  if (arrive(options.spec) === "bloom" && options.spec.bursts?.length && grown) growIn(true);
  setCollage(options.collage ?? null);
  Object.assign(view, viewTarget);
  applyAtmosphere(1);
  placeCamera();

  const sunDir = new THREE.Vector3(), camForward = new THREE.Vector3(), sunPoint = new THREE.Vector3(), sunScreen = new THREE.Vector2();
  const fogColorTmp = new THREE.Color(), fogShadowTmp = new THREE.Color(), fogCenterTmp = new THREE.Vector3(), fogSubjectTmp = new THREE.Vector3();
  const render = () => {
    if (!width || !height || holding) return;
    sky.mesh.position.copy(camera.position);
    const night = sky.uniforms.stars.value > 0.5;
    if (toon && --toonSweepIn <= 0) { toonSweep(scene); toonSweepIn = 20; }
    toonUniforms.uToonSketch.value = sketch;
    toonUniforms.uToonClean.value = clean;
    toonUniforms.uToonShade.value.copy(sketch ? TOON_SHADE.drawn : TOON_SHADE.painted);
    toonFrame(toon, { key, hemi, env: scene.environmentIntensity }, sketch ? 0.74 : 0.42);
    let ink;
    if (toon) {
      const fog = scene.fog as THREE.Fog;
      ink = clean
        ? { strength: toon, color: inkColor.copy(roomInk), fadeNear: fog.near, fadeFar: fog.far + 6, paper: fog.color, drawn: 1, clean: true }
        : { strength: toon, color: inkColor.copy(sketch ? inkDrawn : night ? inkNight : inkDay), fadeNear: fog.near * 0.85, fadeFar: fog.far, paper: fog.color, drawn: sketch };
    }
    // The lens: focused on the subject, its sharp zone as deep as the subject is wide; the sun's rays by day, strongest
    // when it's low (dawn, sunset), and only while the sun is truly in front of the camera (smoothly fading to 0 as it
    // glides past the screen edge so the flare never sticks or teleports when orbiting!).
    camera.updateMatrixWorld();
    camera.getWorldDirection(camForward);
    sunDir.copy(sky.uniforms.glowDir.value).applyAxisAngle(UP_AXIS, sky.mesh.rotation.y).normalize();
    const sunDot = camForward.dot(sunDir);
    const realOutdoor = field || Boolean(placeUpdate && !indoor) || latest.setting === "meadow" || latest.setting === "pond" || latest.setting === "waterfall";
    const outdoorAir = realOutdoor && !studioSet.visible && !indoor && !sea && !book && !toon && wash < 0.05;
    const allowSunOptics = (realOutdoor || lensFlareOn || cinemaLook === "golden") && !studioSet.visible && !indoor && !sea && !book;
    const horizonFade = THREE.MathUtils.smoothstep(sunDir.y, -0.05, 0.03);
    let sunVis = 0;
    let rayVis = 0;
    if (sunDot > 0.02 && allowSunOptics) {
      sunPoint.copy(camera.position).addScaledVector(sunDir, 50).project(camera);
      if (sunPoint.z < 1) {
        const u = sunPoint.x * 0.5 + 0.5;
        const v = sunPoint.y * 0.5 + 0.5;
        sunScreen.set(u, v);
        const offX = Math.max(0, -u, u - 1);
        const offY = Math.max(0, -v, v - 1);
        const offDist = Math.hypot(offX, offY);
        // Tight visibility for camera aperture flare & iris ghosts (fades smoothly as sun/moon exits the frame).
        const angleFade = THREE.MathUtils.smoothstep(sunDot, 0.16, 0.48);
        const edgeFade = 1 - THREE.MathUtils.smoothstep(offDist, 0.0, 0.32);
        sunVis = angleFade * edgeFade * horizonFade;
        // Wider oblique visibility for screen-space crepuscular silhouette shafts streaming from an off-screen sun/moon!
        const rayAngle = THREE.MathUtils.smoothstep(sunDot, 0.04, 0.36);
        const rayEdge = 1 - THREE.MathUtils.smoothstep(offDist, 0.05, 0.92);
        rayVis = rayAngle * rayEdge * horizonFade;
      }
    }
    const sunAhead = rayVis > 0.002;
    const low = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.05, 0.45);
    const weatherDim = overcastSky ? 0.32 : 1;
    // 360-degree world-space volumetric shafts + atmospheric GI bounce: stays alive at EVERY camera angle (including
    // 90-degree sideways and night moonlight!) so rays and atmospheric GI never vanish when orbiting!
    const volStrength = outdoorAir && horizonFade > 0.01
      ? (night
          ? (cinemaLook === "golden" || lensFlareOn ? 0.92 : 0.58)
          : (cinemaLook === "golden" || lensFlareOn ? 1.08 : 0.36 + 0.48 * low))
        * horizonFade * weatherDim
      : 0;
    // Optical multi-element camera/eye lens flare: works in both daylight/sunset AND moonlit night!
    const flareStrength = (lensFlareOn
      ? (night ? 0.82 : 1.05)
      : cinemaLook === "golden"
        ? (night ? 0.56 : 0.78)
        : sunAhead && !toon && (low > 0.35 || night)
          ? (night ? 0.24 : 0.26 * low)
          : 0) * weatherDim;
    const flareOrigin = (sunVis > 0.002 || rayVis > 0.002) ? sunScreen : null;
    // When 3D photos are present, extend the sharp depth-of-field zone across both the hero blooms AND all photos so
    // the sender's memories stay tack-sharp while distant background trees, hills, and sky keep creamy telephoto bokeh!
    const collageSpan = collage
      ? Math.max(latest.heartStems ? 2.15 : 1.55, viewTarget.front * 1.1 + 0.95)
      : 0;
    const auroraHeroDof = latest.effects.includes("aurora") && (latest.setting === "single" || latest.setting === "spray") && !collage;
    const baseRange = cinemaLook
      ? viewTarget.radius * (cinemaLook === "film" ? 0.28 : 0.4)
      : auroraHeroDof
        ? viewTarget.radius * 0.44
        : viewTarget.radius;
    let glassProgress = 1;
    if (brokenGlass && motion && glassStart !== null) {
      const elapsed = boxNow() - glassStart;
      if (elapsed < 0) {
        glassProgress = 0;
      } else {
        if (!glassSoundPlayed && !holding) {
          glassSoundPlayed = true;
          playGlassShatterSound(0.72);
        }
        glassProgress = THREE.MathUtils.clamp(elapsed / GLASS_DUR, 0, 1);
      }
    }
    const rawHeldFocus = bouquetPhysics?.heldFlowerFocusDist ?? null;
    const focusBlend = heldDofBlend;
    const baseDofRange = Math.max(baseRange, collageSpan);
    const baseDofAperture = cinemaLook ? (collage ? 1.16 : (cinemaLook === "film" ? 1.75 : 1.62)) : auroraHeroDof ? 1.62 : 1;
    const activeCamFocus = flyFocusBlend > 0.001
      ? THREE.MathUtils.lerp(camDistance, flyFocusDist, flyFocusBlend)
      : camDistance;
    const smoothFocus = rawHeldFocus !== null
      ? THREE.MathUtils.lerp(activeCamFocus, heldDofFocus, focusBlend)
      : THREE.MathUtils.lerp(activeCamFocus, heldDofFocus, focusBlend);
    finish.render(clock, {
      night, glow: current?.glow, ink: ink ?? (wash ? { strength: 0.3, color: inkColor.set("#6b5440"), fadeNear: 14, fadeFar: 30, paper: (scene.fog as THREE.Fog).color } : undefined),
      light: sky.uniforms.glow.value, wash,
      lens: {
        focus: smoothFocus,
        range: THREE.MathUtils.lerp(baseDofRange, 2.05, focusBlend),
        // Skip heavy 30-tap bokeh on wide stacked multi-system landscapes unless cinema/aurora-hero/held-flower DoF is active!
        blur: !painted && !vanGoghActive && !(current?.noAO && !cinemaLook) && (!sceneHeavy || Boolean(cinemaLook) || auroraHeroDof || focusBlend > 0.01),
        aperture: THREE.MathUtils.lerp(baseDofAperture, 0.88, focusBlend),
        bokehPop: cinemaLook ? 0.75 : auroraHeroDof ? 0.55 : 0,
        sun: sunAhead ? sunScreen : null,
        sunColor: sky.uniforms.glow.value,
        rays: (night ? 0.16 : 0.1 + 0.22 * low) * rayVis * (painted ? 1.5 : 1) * (cinemaLook === "golden" || lensFlareOn ? 1.35 : 1) * weatherDim,
      },
      // (Gouache while the sun is high, turning to oil as it sinks: tied to the sun's height, so it changes with it.)
      paint: painted ? { oil: paintMedium ?? 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.12, 0.38) } : undefined,
      vanGogh: vanGoghActive ? {
        vignette: vanGoghVignette,
        canvasColor: vgCanvasCol,
        wallColor: vgWallCol,
        tableColor: vgTableCol,
        lineColor: vgLineCol,
        orbColor: vgOrbCol,
      } : undefined,
      // Volumetric 3D mist/fog/smoke runs STRICTLY when explicitly requested in the prompt (zero unasked auto-fog!).
      fog: latest && latest.setting !== "underwater" && Boolean(latest.fog || latest.weather.includes("mist"))
        ? (() => {
          const kind = latest.fog?.kind ?? "mist";
          const isSmoke = kind === "smoke";
          const customHex = latest.fog?.color;
          if (customHex) {
            const darkCustom = customHex === "#252a36";
            fogColorTmp.set(darkCustom ? (night ? "#464f66" : "#5c6475") : customHex);
            fogShadowTmp.set(darkCustom ? "#10131a" : mix(customHex, night ? "#0d1226" : "#3a4052", isSmoke ? 0.62 : 0.45));
          } else if (night) {
            if (latest.effects.includes("aurora")) {
              const pal = auroraPaletteFor(latest);
              fogColorTmp.set("#a8d0ea").lerp(pal.ambient, 0.38);
              fogShadowTmp.set("#132338");
            } else {
              fogColorTmp.set(isSmoke ? "#8d9ab8" : "#9db2de");
              fogShadowTmp.set(isSmoke ? "#161a2c" : "#1d254a");
            }
          } else if (latest.sky === "sunset" || latest.sky === "dawn") {
            fogColorTmp.set(isSmoke ? "#f2c6a6" : "#ffdcc0");
            fogShadowTmp.set(isSmoke ? "#6b5064" : "#9b748e");
          } else if (latest.surface === "window") {
            // Warm cozy sunlit window air mist (matches natural afternoon sunlight streaming across the wooden sill)
            fogColorTmp.set(isSmoke ? "#e8dec8" : "#ffefd4");
            fogShadowTmp.set(isSmoke ? "#84786a" : "#d4bfa3");
          } else {
            fogColorTmp.set(isSmoke ? "#dde3ec" : "#f5f2ec");
            fogShadowTmp.set(isSmoke ? "#687285" : "#b2bccb");
          }

          // Scene-aware physical world-space dimensions (anchored to world origin & groundY, never camera-attached!)
          const subjectR = Math.max(0.95, current?.view.radius ?? 1.35);
          const subjectAbove = Math.max(0.8, current?.view.above ?? 1.15);
          const subjectH = Math.max(1.35, subjectAbove * 1.85);
          const isIndoorSurface = Boolean(latest.surface && latest.surface !== "beach" && latest.surface !== "picnic" && latest.surface !== "bench");
          const isOpenLandscape = Boolean(
            field
            || latest.setting === "meadow"
            || latest.setting === "pond"
            || latest.setting === "moonpond"
            || latest.setting === "waterfall"
            || latest.setting === "lanternhill"
            || latest.setting === "diorama"
            || latest.surface === "beach"
            || latest.surface === "picnic"
            || latest.surface === "bench",
          );

          let fogHeight: number;
          let fogRadius: number;
          let cloudScale: number;
          let clearRadius: number;
          if (isIndoorSurface) {
            // Compact tabletop / sunny window sill volume — sits right on the wooden sill/table without filling the sky!
            fogHeight = kind === "dryice" ? 0.58 : kind === "mist" ? 0.98 : kind === "fog" ? 1.28 : 1.45;
            fogRadius = Math.max(3.4, subjectR * 2.6);
            cloudScale = 0.16;
            clearRadius = subjectR * 0.68;
          } else if (isOpenLandscape) {
            // Ground-hugging landscape fog bank — wraps meadows, ponds, waterfalls & beaches cleanly below the night sky/stars!
            fogHeight = kind === "dryice" ? 0.95 : kind === "mist" ? 1.45 : kind === "fog" ? 2.05 : 2.25;
            fogRadius = kind === "dryice" ? 11.5 : kind === "smoke" ? 13.5 : 16.5;
            cloudScale = kind === "dryice" ? 0.088 : kind === "smoke" ? 0.076 : 0.064;
            clearRadius = Math.max(1.05, subjectR * 0.72);
          } else {
            // Studio bouquet, vase, box, portrait, or companion — scaled proportionally to the arrangement's own height & width!
            fogHeight = kind === "dryice"
              ? Math.min(1.15, subjectH * 0.44)
              : kind === "mist"
                ? Math.min(1.75, subjectH * 0.70)
                : kind === "fog"
                  ? Math.min(2.20, subjectH * 0.90)
                  : Math.min(2.50, subjectH * 1.04);
            fogRadius = Math.max(4.4, subjectR * 3.3);
            cloudScale = kind === "dryice" ? 0.145 : 0.118;
            clearRadius = Math.max(0.92, subjectR * 0.72);
          }

          fogCenterTmp.set(0, floor, 0);
          fogSubjectTmp.set(0, floor + subjectAbove * 1.05, 0);
          return {
            kind,
            groundY: floor,
            fogCenter: fogCenterTmp,
            worldTurn: sky.mesh.rotation.y,
            fogHeight,
            fogRadius,
            cloudScale,
            subjectPos: fogSubjectTmp,
            clearRadius,
            sunDirWorld: sunDir,
            fogColor: fogColorTmp,
            shadowColor: fogShadowTmp,
          };
        })()
        : undefined,
      cinema: (cinemaLook || volStrength > 0.005 || (flareStrength * Math.max(sunVis, rayVis)) > 0.005)
        ? { mode: cinemaLook, flare: flareStrength, volumetric: volStrength, sun: flareOrigin, sunVis, rayVis, sunDirWorld: sunDir, sunColor: sky.uniforms.glow.value }
        : undefined,
      art: artMode !== "none" || brokenGlass ? { mode: artMode, glass: brokenGlass, glassProgress } : undefined,
      spectrum: spectrumMode ? { mode: spectrumMode, soloSlice: spectrumSoloSlice } : undefined,
    });
    if (!shown) { shown = true; options.onShown?.(); }
  };
  let resizeFrame = 0;
  const resize = () => {
    resizeFrame = 0;
    const nextWidth = host.clientWidth, nextHeight = host.clientHeight;
    if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
    width = nextWidth; height = nextHeight;
    pixelRatio = targetPixelRatio(width, height);
    renderer.setSize(width, height, false);
    finish.setSize(width, height, pixelRatio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // A screen turned upright (or back) rearranges the photos to suit it.
    if ((camera.aspect < 0.9) !== narrow) { narrow = camera.aspect < 0.9; if (collageInput) { buildCollage(); collage?.update(collageStart === null ? -1 : boxNow() - collageStart, clock); frameGift(); } }
    placeCamera(); // the fit distance depends on the canvas shape
    renderer.shadowMap.needsUpdate = true;
    render();
  };
  // Resize on the next frame, outside the observer callback, so a size change can never re-enter it.
  const resizer = new ResizeObserver(() => { if (!resizeFrame) resizeFrame = requestAnimationFrame(resize); });
  resizer.observe(host); resize();
  const isOnScreen = () => {
    const over = document.querySelector(".is-fullscreen");
    return visible && !document.hidden && !(over && !over.contains(host));
  };
  /** Off-screen canvases defer scene rebuilds until scrolled into view, cutting CPU/GPU switch cost in half. */
  let deferredSpec: FlowerSpec | null = null;
  let switchToken = 0, switchFrame = 0, switchTimer = 0;
  const cancelPendingSwitch = () => {
    if (switchFrame) { cancelAnimationFrame(switchFrame); switchFrame = 0; }
    if (switchTimer) { window.clearTimeout(switchTimer); switchTimer = 0; }
  };
  /**
   * Smooth zero-lag scene switch:
   * 1) Immediately pauses the old 3D render loop (`holding = true`) and raises the frosted loading screen.
   * 2) Yields one compositor frame so the loading screen paints cleanly (and any open modal closes instantly)
   *    before heavy Three.js geometry/PMREM creation begins.
   * 3) Builds the new scene, precompiles shaders + async GLBs behind the veil, renders 1 warm-up frame,
   *    and fades the loading veil away into a butter-smooth 60 FPS scene.
   */
  const switchTo = (spec: FlowerSpec) => {
    const token = ++switchToken;
    const startedAt = performance.now();
    cancelPendingSwitch();
    pending = null;
    deferredSpec = null;
    holding = true;
    options.onSwitching?.(true);
    switchFrame = requestAnimationFrame(() => {
      switchFrame = 0;
      switchTimer = window.setTimeout(() => {
        switchTimer = 0;
        if (token !== switchToken || worldDisposed) return;
        asyncLoads = [];
        setMood(spec, true);
        show(spec);
        if (arrive(spec) === "box") phase = "idle";
        else growIn(true);
        // Frame and light the incoming scene immediately behind the loading veil so frame 1 is sharp & settled.
        Object.assign(view, viewTarget);
        applyAtmosphere(1);
        sky.ease(1);
        (scene.fog as THREE.Fog).color.copy(fogTarget);
        groundMaterial.color.copy(groundTarget);
        placeCamera();
        holdPromise.then(() => {
          if (token !== switchToken || worldDisposed) return;
          if (phase === "in") phaseStart = boxNow();
          last = 0;
          slowFrames.sum = 0; slowFrames.count = 0;
          renderer.shadowMap.needsUpdate = true;
          // 2 silent warm-up frames behind the veil ensure all GPU textures, VAOs & shadow maps are 100% resident before reveal!
          render();
          render();
          // Keep the frosted veil up for at least 280ms so fast scenes fade calmly instead of flickering for 1 frame.
          const remaining = Math.max(0, 280 - (performance.now() - startedAt));
          switchTimer = window.setTimeout(() => {
            switchTimer = 0;
            switchFrame = requestAnimationFrame(() => {
              switchFrame = 0;
              if (token !== switchToken || worldDisposed) return;
              options.onSwitching?.(false);
            });
          }, remaining);
        });
      }, 40);
    });
  };
  const watcher = new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible && deferredSpec && isOnScreen()) {
      const next = deferredSpec;
      deferredSpec = null;
      switchTo(next);
    }
  });
  watcher.observe(host);

  // Looking around (bounded orbit controls, the same in every scene):
  //  · Drag (mouse, pen or one finger) orbits around the gift: across turns it (up to ±35°), up and down raises or
  //    lowers the eye (from eye level up to ~22° above). It stays where it's left, gliding on a little after a flick.
  //  · Pinch or scroll zooms; two fingers (or a right / shift drag) slide the view. Double-tap / double-click resets.
  //  · With a mouse, just hovering also leans the view a little (±8°), so it feels alive before anyone clicks.
  //  · Keyboard: arrows orbit, + / − zoom, 0 resets, Enter opens a waiting box. The canvas is focusable and labelled.
  let dragging = false, lastX = 0, lastY = 0, dragMode: "pan" | "orbit" = "orbit", following = false;
  /** The orbit's glide after a flick (radians per second). */
  const spin = { yaw: 0, tilt: 0 };
  let lastMoveAt = 0, wasFull = false, lastTap = { x: 0, y: 0, at: -Infinity };
  // Fingers on the canvas: one orbits (or, tapped, opens a waiting box); two pinch to zoom and slide together to pan.
  const fingers = new Map<number, { x: number; y: number }>();
  let pinchFrom = 0, pinchZoom = 1, pinchMid = { x: 0, y: 0 }, tap: { x: number; y: number; at: number } | null = null;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const midpoint = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  /** Radians of orbit per pixel dragged: about the whole range across the canvas, whatever its size. */
  const orbitPerPixel = () => 2.6 / Math.max(320, Math.min(width || 800, 1400));
  /** Shows a turn or slide straight away when nothing animates (reduced motion). */
  const settleStill = () => {
    if (motion) return;
    Object.assign(pan, panTarget);
    zoom = zoomTarget; turnNow = turnY; tiltNow = tiltY;
    pivot.rotation.set(0, turnY, 0); floorGroup.rotation.y = placeGroup.rotation.y = petalGroup.rotation.y = airGroup.rotation.y = boxGroup.rotation.y = weatherGroup.rotation.y = turnY;
    carousel(turnY);
    if (collage) placeCollage();
    sky.mesh.rotation.y = scene.environmentRotation.y = turnY; key.position.copy(keyBase).applyAxisAngle(UP_AXIS, keyTurn(turnY));
    placeCamera(); render();
  };
  const recenter = () => { if (zoomTarget >= 0.98) { panTarget.x = 0; panTarget.y = 0; } };
  const look = (yaw: number, tilt: number) => {
    turnY = turnTo(turnY + yaw); tiltY = tiltTo(tiltY + tilt);
    lastSteer = performance.now(); spin.yaw = spin.tilt = 0;
    settleStill();
  };
  const zoomBy = (factor: number) => {
    zoomTarget = zoomTo(zoomTarget * factor);
    if (!dragging) recenter(); // zoomed back out, the view centers itself again
    settleStill();
  };
  const resetView = () => {
    turnY = 0; tiltY = 0; zoomTarget = 1; panTarget.x = panTarget.y = 0; spin.yaw = spin.tilt = 0;
    settleStill();
  };
  const down = (e: PointerEvent) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
    spin.yaw = spin.tilt = 0;
    if (cinemaOrbit) {
      cinemaOrbit = false;
      window.dispatchEvent(new CustomEvent("aphrodite:cinema-state", { detail: { enabled: false } }));
    }
    if (fingers.size === 2) { pinchFrom = spread(); pinchZoom = zoomTarget; pinchMid = midpoint(); dragging = false; tap = null; return; }
    if (e.button === 0 && fingers.size === 1 && bouquetPhysics && !unboxing && !booking && phase === "idle" && bouquetPhysics.pointerDown(e.clientX, e.clientY)) {
      dragging = false; tap = null; canvas.style.cursor = "grabbing";
      return;
    }
    dragging = true; lastX = e.clientX; lastY = e.clientY; lastMoveAt = performance.now();
    // A drag orbits; a right-button or shift drag slides the view instead.
    dragMode = e.button === 2 || e.shiftKey ? "pan" : "orbit";
    tap = e.button === 0 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
  };
  const move = (e: PointerEvent) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (bouquetPhysics?.grabbing) {
      bouquetPhysics.pointerMove(e.clientX, e.clientY);
      if (!bouquetPhysics.grabbing) canvas.style.cursor = "";
      return;
    }
    const perPixel = (2 * camDistance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, height);
    if (fingers.size === 2 && pinchFrom > 0) {
      // Two fingers: pinch to zoom, and the pair sliding together moves the view with them.
      const mid = midpoint();
      panTarget.x -= (mid.x - pinchMid.x) * perPixel; panTarget.y += (mid.y - pinchMid.y) * perPixel;
      clampPan(panTarget);
      pinchMid = mid;
      zoomTarget = zoomTo((pinchZoom * pinchFrom) / Math.max(1, spread()));
      settleStill();
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (dragMode === "orbit") {
      const now = performance.now(), dt = Math.max(8, now - lastMoveAt) / 1000, rate = orbitPerPixel();
      lastMoveAt = now;
      const yaw = dx * rate, tilt = dy * rate * 0.7;
      turnY = turnTo(turnY + yaw); tiltY = tiltTo(tiltY + tilt);
      // The flick's speed, smoothed, so letting go glides on a little instead of stopping dead.
      spin.yaw = spin.yaw * 0.6 + (yaw / dt) * 0.4; spin.tilt = spin.tilt * 0.6 + (tilt / dt) * 0.4;
      lastSteer = now;
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) canvas.style.cursor = "grabbing";
    } else {
      // One pixel of drag moves the camera one pixel's worth of the scene, so it stays under the pointer.
      panTarget.x -= dx * perPixel; panTarget.y += dy * perPixel;
      clampPan(panTarget);
    }
    settleStill();
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinchFrom = 0;
    if (bouquetPhysics?.grabbing) {
      bouquetPhysics.pointerUp(e.clientX, e.clientY, e.type === "pointercancel");
      tap = null; dragging = false; canvas.style.cursor = "";
      return;
    }
    const now = performance.now();
    if (e.type === "pointerup" && tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && now - tap.at < 500) {
      // A second tap close by, soon after the first, puts the view back where it started.
      if (now - lastTap.at < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { resetView(); lastTap.at = -Infinity; }
      else {
        lastTap = { x: e.clientX, y: e.clientY, at: now };
        const photo = photoAt(e);
        // (A box or book still to open, or a bud waiting to open, takes the tap as before.)
        const boxWaits = (unboxing && unboxing.openedAt === null) || (booking && booking.openedAt === null) || (!unboxing && budAt > 0 && !!current?.bloom?.waiting());
        if (photo !== null) options.onPhoto?.(photo);
        else if (!boxWaits && bouquetPhysics?.state === "untied" && bouquetPhysics.tapFallen(e.clientX, e.clientY)) { /* hopped fallen flower */ }
        else if (!boxWaits && bouquetPhysics?.state === "tied" && bouquetPhysics.tapTiedFlower(e.clientX, e.clientY)) { /* plucked or returned single flower */ }
        else if (!boxWaits && motion && brushHeroOakAt(e.clientX, e.clientY, 0, 0, 1.55, 0.26)) { /* brushed oak branches & shook loose leaves */ }
        else if (boxWaits || !motion || !pokeAt(e.clientX, e.clientY)) openBox();
      }
      spin.yaw = spin.tilt = 0;
    if (cinemaOrbit) {
      cinemaOrbit = false;
      window.dispatchEvent(new CustomEvent("aphrodite:cinema-state", { detail: { enabled: false } }));
    }
    }
    // Held still before letting go (or nothing animates): no glide.
    if (now - lastMoveAt > 90 || !motion || e.type === "pointercancel") spin.yaw = spin.tilt = 0;
    tap = null; dragging = false; canvas.style.cursor = "";
    if (!fingers.size && dragMode === "pan") recenter();
    if (!fingers.size) settleStill();
  };
  const noMenu = (e: Event) => e.preventDefault(); // right-drag slides, so no menu pops up over the scene
  /**
   * The mouse leans the view a little just by moving over the scene, like stepping a little around a real gift:
   * across turns the view around it (the scene, its sky and its light together, so it's the camera that seems to
   * move), and up and down lifts or lowers the eye a touch. The gift stays centered. Zoomed in, the view also slides.
   */
  const FOLLOW_REACH = 0.6;
  let lastOakHover: [number, number, number] | null = null;
  const oakBrushRay = new THREE.Raycaster(), oakBrushNdc = new THREE.Vector2(), oakBrushPush = new THREE.Vector3(), oakBrushFwd = new THREE.Vector3();
  const brushHeroOakAt = (clientX: number, clientY: number, dx: number, dy: number, force: number, wide = 0.20) => {
    const heroOak = current?.group?.userData?.heroOak as {
      brushWorld?: (o: THREE.Vector3, d: THREE.Vector3, p: THREE.Vector3, f: number, w?: number) => boolean;
      tapSwing?: (ray: THREE.Raycaster) => boolean;
    } | undefined;
    if (!heroOak?.brushWorld) return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    oakBrushNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
    camera.updateMatrixWorld();
    oakBrushRay.setFromCamera(oakBrushNdc, camera);
    // On an explicit tap/click (dx === 0 && dy === 0), let tapping the wooden rope swing push it first!
    if (dx === 0 && dy === 0 && heroOak.tapSwing?.(oakBrushRay)) return true;
    const e = camera.matrixWorld.elements;
    if (dx === 0 && dy === 0) {
      oakBrushPush.set(-e[8], -0.45 - e[9], -e[10]).normalize();
    } else {
      oakBrushFwd.set(e[8], e[9], e[10]);
      oakBrushPush.set(e[0] * dx - e[4] * dy, e[1] * dx - e[5] * dy, e[2] * dx - e[6] * dy).normalize().addScaledVector(oakBrushFwd, -0.28).normalize();
    }
    return heroOak.brushWorld(oakBrushRay.ray.origin, oakBrushRay.ray.direction, oakBrushPush, force, wide);
  };
  const followMouse = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !motion || dragging || bouquetPhysics?.grabbing || bouquetPhysics?.holdingFlower) return; // keep camera & backdrop steady while holding/plucking a flower!
    // Interactive @thebuggeddev canopy brush: swiping the mouse across the oak bends its real boughs & flutters leaves!
    const prevOak = lastOakHover;
    lastOakHover = [e.clientX, e.clientY, e.timeStamp];
    if (prevOak && current?.group?.userData?.heroOak) {
      const dtMs = e.timeStamp - prevOak[2];
      if (dtMs > 4 && dtMs < 90) {
        const dx = e.clientX - prevOak[0], dy = e.clientY - prevOak[1];
        const vel = Math.hypot(dx, dy) / dtMs;
        if (vel > 0.32) brushHeroOakAt(e.clientX, e.clientY, dx, dy, Math.min(1.25, vel * 0.42), 0.19);
      }
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Measured from the middle of the visible part (left of a docked note), -1 to 1 each way.
    const visibleWidth = Math.max(1, rect.width - insetNow);
    const nx = THREE.MathUtils.clamp(((e.clientX - rect.left) / visibleWidth) * 2 - 1, -1, 1);
    const ny = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    // Eased toward the edges, so the view slows into its furthest turn instead of stopping against it.
    const soft = (v: number) => Math.sin((v * Math.PI) / 2);
    following = true; lastSteer = performance.now();
    aim.x = soft(nx); aim.y = -soft(ny);
    const closer = zoomedInBy();
    if (closer) {
      const limit = panLimit();
      panTarget.x = nx * limit.x * FOLLOW_REACH * closer;
      panTarget.y = -ny * limit.y * FOLLOW_REACH * 0.65 * closer;
    }
  };
  const leaveMouse = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || dragging) return;
    following = false; aim.x = 0; aim.y = 0; // the hover's lean glides back; an orbit stays where it was left
    if (zoomedInBy()) { panTarget.x = 0; panTarget.y = 0; }
    collage?.hover?.(null);
    for (const c of critters) c.onPointer?.(null, camRight, camUp);
  };
  canvas.addEventListener("pointermove", followMouse);
  canvas.addEventListener("pointerleave", leaveMouse);
  const pointerRay = new THREE.Raycaster(), pointerAt = new THREE.Vector2();
  const pokeA = new THREE.Vector3(), pokeB = new THREE.Vector3(), pokeScale = new THREE.Vector3();
  /** Where a point in the world shows on the canvas, in pixels from its top left. */
  const onScreen = (v: THREE.Vector3, rect: DOMRect) => { v.project(camera); return { x: (v.x + 1) / 2 * rect.width, y: (1 - v.y) / 2 * rect.height, z: v.z }; };
  /** What's under a point on the canvas: someone to poke (nearest the viewer first), else a flower. */
  const tapTarget = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
    camera.updateMatrixWorld();
    let best: { kind: "poke"; item: (typeof pokeables)[number]; z: number; dx: number; dy: number } | { kind: "bloom"; o: THREE.Object3D; z: number } | null = null;
    if (activeFireworks) activeFireworks.triggerBurst(clock);
    if (activeSparkler) activeSparkler.flare(clock);
    for (const item of pokeables) {
      if (!item.object.visible || !item.object.parent) continue;
      item.object.getWorldPosition(pokeA); item.object.getWorldScale(pokeScale);
      const h = item.height * pokeScale.y;
      pokeB.copy(pokeA).y += h;
      const foot = onScreen(pokeA, rect), head = onScreen(pokeB, rect);
      const tall = Math.abs(foot.y - head.y), cx = (foot.x + head.x) / 2, cy = (foot.y + head.y) / 2;
      // (A box about it: as wide as it is tall for a cat, two thirds for someone standing; never under 26 px to hit.)
      const halfW = Math.max(26, tall * (item.height < 0.6 ? 0.9 : 0.48)), halfH = Math.max(26, tall * 0.62);
      if (Math.abs(x - cx) < halfW && Math.abs(y - cy) < halfH && (!best || foot.z < best.z)) {
        best = { kind: "poke", item, z: foot.z, dx: THREE.MathUtils.clamp((x - cx) / halfW, -1, 1), dy: THREE.MathUtils.clamp((y - cy) / halfH, -1, 1) };
      }
    }
    if (best || !current) return best;
    for (const o of current.blooms) {
      if (!o.visible) continue;
      o.getWorldPosition(pokeA); o.getWorldScale(pokeScale);
      const r = 0.16 * Math.max(pokeScale.x, 0.3);
      pokeB.copy(pokeA).y += r;
      const at = onScreen(pokeA, rect), up = onScreen(pokeB, rect);
      const reach = Math.max(18, Math.abs(at.y - up.y) * 1.4);
      if (Math.hypot(x - at.x, y - at.y) < reach && (!best || at.z < best.z)) best = { kind: "bloom", o, z: at.z };
    }
    return best;
  };
  // (Development only: where each tappable thing shows on the page, for the animation checks.)
  if (import.meta.env?.DEV) ((globalThis as { __pokeWorlds?: (() => { x: number; y: number }[])[] }).__pokeWorlds ??= []).push(() => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 50 || rect.bottom < 0 || rect.top > innerHeight || getComputedStyle(canvas).visibility === "hidden") return [];
    if ((globalThis as { __pokeBlooms?: boolean }).__pokeBlooms) return (current?.blooms ?? []).map(o => {
      o.getWorldPosition(pokeA);
      const at = onScreen(pokeA, rect);
      return { x: rect.left + at.x, y: rect.top + at.y };
    });
    return pokeables.filter(i => i.object.visible && i.object.parent).map(i => {
      i.object.getWorldPosition(pokeA); i.object.getWorldScale(pokeScale);
      pokeA.y += i.height * pokeScale.y * 0.5;
      const at = onScreen(pokeA, rect);
      return { x: rect.left + at.x, y: rect.top + at.y };
    });
  });
  const pokePush = new THREE.Vector3(), pokeFwd = new THREE.Vector3();
  /** A tap on someone: they react, and hearts float up from them. On a flower: it sways and lets fall a few petals. */
  const pokeAt = (clientX: number, clientY: number) => {
    const hit = tapTarget(clientX, clientY);
    if (!hit) return false;
    if (hit.kind === "poke") {
      // Compute world-space horizontal push vector AWAY from where the viewer tapped!
      camera.updateMatrixWorld();
      camRight.setFromMatrixColumn(camera.matrixWorld, 0);
      camRight.y = 0;
      if (camRight.lengthSq() > 1e-6) camRight.normalize();
      camera.getWorldDirection(pokeFwd);
      pokeFwd.y = 0;
      if (pokeFwd.lengthSq() > 1e-6) pokeFwd.normalize();
      // Hitting left side (dx < 0) pushes right (+camRight); hitting right (dx > 0) pushes left (-camRight);
      // hitting center pushes away from the camera (+pokeFwd).
      pokePush.set(0, 0, 0)
        .addScaledVector(camRight, -hit.dx * 1.15)
        .addScaledVector(pokeFwd, 0.55 - Math.abs(hit.dx) * 0.25);
      if (pokePush.lengthSq() < 1e-5) pokePush.copy(pokeFwd);
      pokePush.normalize();
      const delay = hit.item.critter?.poke?.({ screenDx: hit.dx, screenDy: hit.dy, pushDir: pokePush.clone() });
      if (delay !== -1) {
        pokeHearts.push({ at: boxNow() + (typeof delay === "number" ? delay : 0.15), object: hit.item.object, height: hit.item.height });
      }
    } else {
      const was = wobbles.find(w => w.o === hit.o);
      if (was) was.at = boxNow(); else wobbles.push({ o: hit.o, base: hit.o.rotation.z, at: boxNow() });
      hit.o.getWorldPosition(pokeA);
      playPetalFallSound();
      const spray = burstSpray("petals", { colors: latest ? petalColors(latest) : [], origin: pokeA.clone(), floor, scale: 0.48, spread: "fall", count: 8, seed: Math.floor(boxNow() * 1000) });
      scene.add(spray.object); sprays.push(spray);
    }
    return true;
  };
  /** The photo under the pointer, if there is one (and photos can be opened here). */
  const photoAt = (e: PointerEvent): number | null => {
    if (!collage || !options.onPhoto || (collageStart === null && motion)) return null;
    const rect = canvas.getBoundingClientRect();
    pointerAt.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    pointerRay.setFromCamera(pointerAt, camera);
    return collage.pick(pointerRay);
  };
  const hover = (e: PointerEvent) => {
    if (motion && !dragging && critters.some(c => c.onPointer)) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerAt.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        camera.updateMatrixWorld();
        pointerRay.setFromCamera(pointerAt, camera);
        camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
        for (const c of critters) c.onPointer?.(pointerRay.ray, camRight, camUp);
      }
    }
    if (e.pointerType === "mouse" && !dragging && motion && bouquetPhysics && !unboxing && !booking && phase === "idle") {
      const bpCursor = bouquetPhysics.hover(e.clientX, e.clientY);
      if (bpCursor) {
        canvas.style.cursor = bpCursor;
        collage?.hover?.(null);
        return;
      }
    }
    if (e.pointerType === "mouse" && !dragging && motion && (!collage || !options.onPhoto)) { canvas.style.cursor = tapTarget(e.clientX, e.clientY) ? "pointer" : ""; return; }
    if (e.pointerType !== "mouse" || dragging || !collage || !options.onPhoto) return;
    const photo = photoAt(e);
    canvas.style.cursor = photo !== null ? "pointer" : "";
    collage.hover?.(photo); // photos that answer to it lift toward the viewer
  };
  canvas.addEventListener("pointermove", hover);
  /** Full screen, or the recipient's own view: the wheel belongs to the scene there; elsewhere it scrolls the page. */
  const ownsWheel = () => reveal || !!host.closest(".is-fullscreen");
  const onWheel = (e: WheelEvent) => {
    // A trackpad pinch arrives as a wheel with ctrl held: that always zooms the scene, never the page.
    if (!ownsWheel() && !e.ctrlKey) return;
    e.preventDefault();
    zoomTarget = zoomTo(zoomTarget * Math.exp(e.deltaY * (e.ctrlKey ? 0.006 : 0.0009)));
    if (!dragging && !following) recenter();
    settleStill();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const deg = THREE.MathUtils.degToRad(7) * (e.shiftKey ? 3 : 1);
    switch (e.key) {
      case "ArrowLeft": look(-deg, 0); break;
      case "ArrowRight": look(deg, 0); break;
      case "ArrowUp": look(0, deg * 0.6); break;
      case "ArrowDown": look(0, -deg * 0.6); break;
      case "+": case "=": zoomBy(0.85); break;
      case "-": case "_": zoomBy(1 / 0.85); break;
      case "0": case "Home": resetView(); break;
      case "Enter": case " ": openBox(); break;
      default: return;
    }
    e.preventDefault();
  };
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-roledescription", "3D view");
  canvas.setAttribute("aria-label", VIEW_LABEL);
  canvas.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown + - 0 Enter");
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", noMenu);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKey);

  const tick = (time: number) => {
    // Off screen nothing moves, but the camera keeps up with where it's going, so the scene is framed when it's seen.
    // (Under another scene opened full screen over the page it's out of sight too, though still in the viewport.)
    if (!isOnScreen()) { last = time; if (pull === null) Object.assign(view, viewTarget); return; }
    if (deferredSpec) { const next = deferredSpec; deferredSpec = null; switchTo(next); return; }
    if (holding) { last = time; return; } // (see holdForShaders)
    // Thermal & Battery Frame Pacing: keeps phones cool & leaves GPU headroom for screen recorders without jitter!
    const activelyInteracting = Boolean(
      dragging || following || Math.abs(spin.yaw) > 0.01 || Math.abs(spin.tilt) > 0.01
      || cinemaOrbit || phase !== "idle" || (unboxing && unboxing.openedAt !== null)
      || bouquetPhysics?.holdingFlower || bouquetPhysics?.state === "untied"
      || sprays.length > 0 || wobbles.length > 0
      || (performance.now() - lastSteer < 3500),
    );
    const desiredFps = activelyInteracting ? gpuProfile.targetFps : gpuProfile.idleFps;
    if (desiredFps < 58 && last > 0 && (time - last) < (1000 / desiredFps - 1.5)) {
      return;
    }
    const dt = Math.min(0.05, (time - (last || time)) / 1000); last = time;
    clock += dt * mood.speed;
    // Adaptive FPS & Thermal Watchdog (ZERO flicker — NEVER turns off bloom/postprocessing!):
    // Reacts within ~0.6–0.9s (36 frames) when OBS/recording or heavy stacking increases GPU load: first drops heavy GTAO,
    // then smoothly scales internal resolution down so hot phones, integrated GPUs & 4K recordings stay silky smooth!
    // (Skipped when the user explicitly forced High quality so their override stays locked at crisp maximum detail.)
    const watchdogActive = !(gpuProfile.forced && gpuProfile.preset === "high");
    if (watchdogActive && dt > 0 && dt < 0.048) { slowFrames.sum += dt; slowFrames.count++; }
    if (watchdogActive && slowFrames.count >= 36) {
      const average = slowFrames.sum / slowFrames.count;
      const pacedTarget = (1 / Math.max(20, desiredFps)) * 1.28;
      const slowThreshold = Math.max(gpuProfile.targetFrameMs / 1000, pacedTarget);
      if (average > slowThreshold) {
        slowFrames.fastCount = 0;
        if (quality > 2) {
          quality = 2;
          finish.dropAO();
        } else if (resScale > gpuProfile.minResScale + 0.01 && width && height) {
          resScale = resScale > 0.88 ? 0.82 : resScale > 0.76 ? 0.74 : gpuProfile.minResScale;
          pixelRatio = targetPixelRatio(width, height);
          finish.setSize(width, height, pixelRatio);
        }
      } else if (average < Math.min(0.0155, (1 / Math.max(20, desiredFps)) * 0.96) && resScale < 1.0 && width && height) {
        slowFrames.fastCount++;
        if (slowFrames.fastCount >= 3) {
          slowFrames.fastCount = 0;
          resScale = resScale < 0.78 ? 0.84 : 1.0;
          pixelRatio = targetPixelRatio(width, height);
          finish.setSize(width, height, pixelRatio);
        }
      } else {
        slowFrames.fastCount = 0;
      }
      slowFrames.sum = 0; slowFrames.count = 0;
    }
    const t = clock;

    boxClock += dt;
    if (phase === "out" && current) {
      const p = Math.min(1, (boxNow() - phaseStart) / FOLD), k = 1 - p * p;
      holder.scale.setScalar(Math.max(0.001, outFrom * k));
      for (const o of floorGroup.children) sizeTo(o, "foldScale", k);
      for (const o of boxGroup.children) sizeTo(o, "foldScale", k);
      for (const o of sectionGroup.children) sizeTo(o, "foldScale", k);
      if (p >= 1 && pending) {
        const next = pending;
        show(next); pending = null;
        if (arrive(next) === "box") phase = "idle";
        else growIn(true);
      }
    } else if (phase === "in" && current) {
      const isPapercraft = latest.setting === "diorama" && !!latest.diorama?.startsWith("papercraft");
      const lockedStrokes = latest.style === "vangogh";
      const p = (boxNow() - phaseStart) / GROW;
      holder.scale.setScalar(isPapercraft ? 1 : Math.max(0.001, easeOutCubic(p)));
      let done = p >= 1;
      if (!lockedStrokes) {
        current.blooms.forEach((b, i) => {
          const q = (boxNow() - phaseStart - 0.12 - i * 0.05) / 0.8;
          b.scale.setScalar(Math.max(0.001, (b.userData.scale as number) * easeOutCubic(q)));
          if (q < 1) done = false;
        });
      }
      standing.forEach((o, i) => {
        const q = (boxNow() - phaseStart - 0.25 - i * 0.1) / 0.7;
        sizeTo(o, "restScale", easeOutCubic(q));
        if (q < 1) done = false;
      });
      if (done) {
        holder.scale.setScalar(1);
        current.blooms.forEach(b => b.scale.setScalar(b.userData.scale as number));
        standing.forEach(o => sizeTo(o, "restScale", 1));
        standing = [];
        phase = "idle";
      }
    }
    if (phase !== "out") stepBox(boxClock);
    if (collage) {
      // The whole collage (stand, board, lights) appears with its photos, never before.
      collage.object.visible = collageStart !== null && boxClock >= collageStart - 0.05;
      collage.update(collageStart === null ? -1 : boxClock - collageStart, clock, camera);
    }
    if (burstAt > 0 && boxClock >= burstAt) { burstAt = -1; fireBursts(latest, null); }
    if (budAt > 0 && boxClock >= budAt) { budAt = -1; current?.bloom?.open(!reveal); options.onOpened?.(); }

    // Time-based easing, so the camera and light settle at the same pace on slow and fast screens.
    const ease = 1 - Math.exp(-dt * 2.4);
    // While a box opens, the camera follows one smooth pull-back curve; otherwise it eases toward where it's going.
    const pulled = pull && boxClock - pull.at < PULL_BACK ? THREE.MathUtils.smoothstep(boxClock - pull.at, 0, PULL_BACK) : null;
    if (pulled === null) pull = null;
    for (const k of ["above", "distance", "elevation", "radius", "top", "shift", "minX", "maxX", "front", "stand"] as const) {
      const from = pull?.from[k];
      if (pulled !== null && from !== undefined && Number.isFinite(from) && Number.isFinite(viewTarget[k])) view[k] = from + (viewTarget[k] - from) * pulled;
      else view[k] += (viewTarget[k] - view[k]) * ease;
    }
    // Leaving full screen puts the zoom and slide back, so the page's own preview is framed as designed.
    const full = !!host.closest(".is-fullscreen");
    if (wasFull && !full) { zoomTarget = 1; panTarget.x = panTarget.y = 0; }
    wasFull = full;
    // Smooth Cinema Mode continuous orbit (pauses immediately if user drags or holds a flower)
    if (cinemaOrbit && motion && !dragging && !bouquetPhysics?.holdingFlower) {
      turnY = turnTo(turnY + dt * 0.24);
      const targetTilt = Math.sin(t * 0.35) * 0.055;
      tiltY = tiltTo(tiltY + (targetTilt - tiltY) * (1 - Math.exp(-dt * 1.8)));
      lastSteer = performance.now();
    }
    // A flick keeps orbiting a little after letting go, slowing to a stop; it stops at once against an edge.
    if (!dragging && (spin.yaw || spin.tilt)) {
      const yaw = turnY + spin.yaw * dt, tilt = tiltY + spin.tilt * dt;
      turnY = turnTo(yaw); tiltY = tiltTo(tilt);
      if (turnY !== yaw) spin.yaw = 0;
      if (tiltY !== tilt) spin.tilt = 0;
      const decay = Math.exp(-dt * 5);
      spin.yaw = Math.abs(spin.yaw * decay) < 0.01 ? 0 : spin.yaw * decay;
      spin.tilt = Math.abs(spin.tilt * decay) < 0.01 ? 0 : spin.tilt * decay;
      lastSteer = performance.now();
    }
    tiltNow += (tiltY - tiltNow) * (1 - Math.exp(-dt * (dragging ? 14 : 6)));
    zoom += (zoomTarget - zoom) * (1 - Math.exp(-dt * 6));
    insetNow += (insetRight - insetNow) * (1 - Math.exp(-dt * 6));
    // The slide follows the drag closely, and glides back to center more slowly once let go.
    clampPan(panTarget);
    // A finger's drag is followed tightly; the mouse is followed with a soft, floating lag; the glide home is gentle.
    const follow = 1 - Math.exp(-dt * ((dragging && dragMode === "pan") || pinchFrom > 0 ? 16 : following ? 3.2 : 4.5));
    pan.x += (panTarget.x - pan.x) * follow; pan.y += (panTarget.y - pan.y) * follow;
    placeCamera();
    applyAtmosphere(ease);
    sky.ease(ease); sky.uniforms.time.value = t;
    kit.luminousTime.value = clock;
    kit.pointer.value.set(steer.x, steer.y);
    kit.pointerActive.value += ((following ? 1 : 0) - kit.pointerActive.value) * (1 - Math.exp(-dt * 5.5));
    (scene.fog as THREE.Fog).color.lerp(fogTarget, ease);
    groundMaterial.color.lerp(groundTarget, ease);

    // The mouse's look-around follows on a critically damped spring: it starts softly, glides, and settles in about a
    // second without overshooting, however jerky the mouse. Small steps keep it smooth on slow frames.
    for (let left = dt; left > 1e-4; ) {
      const h = Math.min(left, 1 / 120), w = 4.2;
      steer.vx += (w * w * (aim.x - steer.x) - 2 * w * steer.vx) * h; steer.x += steer.vx * h;
      steer.vy += (w * w * (aim.y - steer.y) - 2 * w * steer.vy) * h; steer.y += steer.vy * h;
      left -= h;
    }
    // The gentle idle sway steps aside while the mouse steers (so two motions never mix) and drifts back in a few
    // seconds after it rests. With photos beside the flowers there is none: they only turn when looked around.
    const resting = !dragging && performance.now() - lastSteer > 2500;
    idle += ((resting ? 1 : 0) - idle) * (1 - Math.exp(-dt * (resting ? 0.6 : 3)));
    // Grounded landscapes, water ponds, beaches, undersea reefs and pop-up books stay rock-solid (never swaying on a turntable);
    // only standalone floating gifts gently breathe when idle, while world layers stay locked to `viewTurn` with the sky.
    const groundedWorld = Boolean(sea || current?.water || placeGroup.children.length > 0 || book || latest?.setting === "lanternhill");
    const swayNow = collage || groundedWorld ? 0 : Math.sin(t * 0.3) * 0.1 * idle;
    turnNow += (turnY - turnNow) * (1 - Math.exp(-dt * (dragging ? 14 : 6)));
    // Keep the studio backdrop rock-steady while the user inspects or waves a held flower!
    if (bouquetPhysics?.holdingFlower) {
      aim.x = 0; aim.y = 0; following = false;
    }
    // Looking around turns the scene, its sky and its light together, as if the viewer stepped around it; the sway is
    // the gift turning on its own, so the sky stays put for that. Never more than ±15° from facing the viewer.
    const viewTurn = turnTo(turnNow + steer.x * LOOK_TURN);
    pivot.rotation.y = turnTo(viewTurn + (bouquetPhysics?.holdingFlower ? 0 : swayNow));
    sky.mesh.rotation.y = scene.environmentRotation.y = viewTurn;
    if (auroraLayer) { auroraLayer.object.rotation.y = viewTurn; auroraLayer.update(t, viewTurn); }
    key.position.copy(keyBase).applyAxisAngle(UP_AXIS, keyTurn(sky.mesh.rotation.y));
    // Update pivot height & world matrices BEFORE bouquetPhysics places the held flower so there is ZERO 1-frame phase jitter!
    const groundMix = bouquetPhysics ? bouquetPhysics.groundedBlend : 0;
    const lift = current?.floats ? Math.sin(t * 0.9) * 0.06 * (1 - groundMix) : 0;
    pivot.position.y = lift;
    pivot.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    bouquetPhysics?.update(dt, t);
    // Smoothly rack Depth-of-Field focus to the held flower (zero instant snap or focus flicker!)
    const liveHeldFocus = bouquetPhysics?.heldFlowerFocusDist ?? null;
    const dofEase = 1 - Math.exp(-dt * 8.5);
    heldDofBlend += ((liveHeldFocus !== null ? 1 : 0) - heldDofBlend) * dofEase;
    if (liveHeldFocus !== null) {
      heldDofFocus = heldDofBlend < 0.02 ? liveHeldFocus : heldDofFocus + (liveHeldFocus - heldDofFocus) * (1 - Math.exp(-dt * 12));
    }
    contact.scale.setScalar((1 - lift * 0.9) * (1 - groundMix * 0.45));
    contactMaterial.opacity = (0.85 - lift * 2) * (1 - groundMix);
    current?.animate?.(t, camera);
    impressionismStrokes?.update(t);
    floorGroup.rotation.y = placeGroup.rotation.y = petalGroup.rotation.y = airGroup.rotation.y = boxGroup.rotation.y = weatherGroup.rotation.y = viewTurn;
    carousel(pivot.rotation.y); // (and round the pop-up book's spine)
    if (collage && !collageInside && !collageAround) placeCollage();
    for (const critter of critters) critter.update(t);
    // Same-frame critically damped 3D camera follow for flying Jirachi (X, Y & Z) — zero 1-frame phase lag or jitter!
    if (flyTarget && motion) {
      floorGroup.updateMatrixWorld(true);
      pivot.updateMatrixWorld(true);
      flyTarget.point.getWorldPosition(flyWorldPos);
      flyTarget.anchor.getWorldPosition(flyAnchorPos);
      flyDelta.set(
        flyWorldPos.x - flyAnchorPos.x,
        (flyWorldPos.y - flyAnchorPos.y) - flyTarget.restY,
        flyWorldPos.z - flyAnchorPos.z,
      );
      for (let left = dt; left > 1e-4;) {
        const h = Math.min(left, 1 / 120), w = 2.6;
        camFollow.vx += (w * w * (flyDelta.x - camFollow.x) - 2 * w * camFollow.vx) * h; camFollow.x += camFollow.vx * h;
        camFollow.vy += (w * w * (flyDelta.y - camFollow.y) - 2 * w * camFollow.vy) * h; camFollow.y += camFollow.vy * h;
        camFollow.vz += (w * w * (flyDelta.z - camFollow.z) - 2 * w * camFollow.vz) * h; camFollow.z += camFollow.vz * h;
        left -= h;
      }
      const fw = flyTarget.weight;
      camera.position.set(
        baseCamPos.x + camFollow.x * (0.6 * fw),
        Math.max(floor + (skyHeroFraming > 0 ? 0.42 : 0.34), baseCamPos.y + camFollow.y * (0.46 * fw)),
        baseCamPos.z + camFollow.z * (0.68 * fw),
      );
      flyLookPos.set(
        baseCamLook.x + camFollow.x * (0.84 * fw),
        baseCamLook.y + camFollow.y * (0.68 * fw),
        baseCamLook.z + camFollow.z * (0.74 * fw),
      );
      camera.lookAt(flyLookPos);
      camera.updateMatrixWorld();
      const liveFlyDist = camera.position.distanceTo(flyWorldPos);
      flyFocusBlend += (1 - flyFocusBlend) * (1 - Math.exp(-dt * 4));
      flyFocusDist = flyFocusBlend < 0.02
        ? liveFlyDist
        : flyFocusDist + (liveFlyDist - flyFocusDist) * (1 - Math.exp(-dt * 8));
    } else if (flyFocusBlend > 0.001) {
      flyFocusBlend = Math.max(0, flyFocusBlend - dt * 3);
    }
    // Lock ocean/beach specular glitter strictly to the live world-space sun or moon disc in the sky at every orbit angle!
    if (placeSetSun) {
      liveSunDir.copy(sky.uniforms.glowDir.value).applyAxisAngle(UP_AXIS, sky.mesh.rotation.y).normalize();
      placeSetSun(liveSunDir, sky.uniforms.glow.value);
    }
    placeUpdate?.(t);
    if (pokeHearts.length) pokeHearts = pokeHearts.filter(h => {
      if (boxNow() < h.at) return true;
      h.object.getWorldPosition(pokeA); h.object.getWorldScale(pokeScale);
      const tall = h.height * pokeScale.y;
      pokeA.y += tall * 0.95;
      const spray = burstSpray("hearts", { colors: [], origin: pokeA.clone(), floor, scale: THREE.MathUtils.clamp(tall * 0.5, 0.22, 0.5), spread: "up", count: 7, seed: Math.floor(h.at * 977) });
      scene.add(spray.object); sprays.push(spray);
      return false;
    });
    for (const item of pokeables) if (item.critter?.hearts?.()) pokeHearts.push({ at: boxNow(), object: item.object, height: item.height });
    for (const l of lovers) if (boxNow() >= l.next) {
      l.next = boxNow() + 3.6;
      l.object.getWorldPosition(pokeA); l.object.getWorldScale(pokeScale);
      pokeA.y += l.height * pokeScale.y * 1.02;
      const spray = burstSpray("hearts", { colors: [], origin: pokeA.clone(), floor, scale: 0.2, spread: "up", count: 3, seed: Math.floor(l.next * 131) });
      scene.add(spray.object); sprays.push(spray);
    }
    if (wobbles.length) wobbles = wobbles.filter(w => {
      const u = (boxNow() - w.at) / 1.8;
      if (u >= 1) { w.o.rotation.z = w.base; return false; }
      w.o.rotation.z = w.base + Math.sin(u * Math.PI * 5) * 0.16 * (1 - u) * (1 - u);
      return true;
    });
    for (const layer of layers) layer.update(t, dt);
    air.update(t); // the mood's air: hearts, fireflies, confetti, dust…
    for (const p of drifting) if (p.mesh.visible) stepPetal(p, dt * mood.speed);
    if (sprays.length) sprays = sprays.filter(spray => {
      if (spray.update(dt)) return true;
      scene.remove(spray.object); spray.dispose();
      return false;
    });
    // Smart Throttled Shadow Map Updates: keeps crisp dynamic shadows at 15–30 Hz while cutting shadow-pass GPU cost by 60–85%!
    shadowTick++;
    const hasDynamicCast = Boolean(
      dragging || phase !== "idle" || (unboxing && unboxing.openedAt !== null)
      || bouquetPhysics?.state === "untied" || bouquetPhysics?.holdingFlower
      || critters.length > 0 || (latest?.creatures?.length ?? 0) > 0 || latest?.heroTree,
    );
    const shadowEvery = gpuProfile.lite
      ? (hasDynamicCast ? 4 : 8)
      : sceneHeavy
        ? (hasDynamicCast ? 3 : 6)
        : (hasDynamicCast ? 2 : 5);
    if (shadowTick % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    render();
  };

  // Without motion, everything is laid out once where it would be at the start (particles too, or they'd all sit at
  // the center, hidden inside the flowers).
  if (motion) renderer.setAnimationLoop(tick); else { air.update(0); critters.forEach(c => c.update(0)); layers.forEach(l => l.update(0, 0)); render(); }

  return {
    setSpec(spec: FlowerSpec) {
      const nextKey = JSON.stringify(spec);
      if (nextKey === specKey) return;
      specKey = nextKey;
      latest = spec;
      if (!motion) {
        setMood(spec, true);
        show(spec);
        air.update(0);
        Object.assign(view, viewTarget);
        applyAtmosphere(1);
        sky.ease(1);
        (scene.fog as THREE.Fog).color.copy(fogTarget);
        groundMaterial.color.copy(groundTarget);
        placeCamera();
        render();
        return;
      }
      if (!isOnScreen()) {
        // Defer off-screen rebuild completely until this canvas scrolls into view (saves 50% CPU/GPU on every switch).
        cancelPendingSwitch();
        switchToken++;
        deferredSpec = spec;
        options.onSwitching?.(false);
        return;
      }
      switchTo(spec);
    },
    async renderAt(spec: FlowerSpec, timeSec = 3.2) {
      asyncLoads = [];
      specKey = JSON.stringify(spec);
      latest = spec;
      setMood(spec);
      show(spec);
      arrive(spec);
      Object.assign(view, viewTarget);
      applyAtmosphere(1);
      placeCamera();
      await Promise.race([
        Promise.all([holdPromise, ...asyncLoads]),
        new Promise<void>(done => setTimeout(done, 7000)),
      ]);
      holding = false;
      clock = timeSec;
      sky.uniforms.time.value = timeSec;
      Object.assign(view, viewTarget);
      applyAtmosphere(1);
      placeCamera();
      current?.animate?.(timeSec, camera);
      impressionismStrokes?.update(timeSec);
      renderer.shadowMap.needsUpdate = true;
      if (placeSetSun) {
        liveSunDir.copy(sky.uniforms.glowDir.value).applyAxisAngle(UP_AXIS, sky.mesh.rotation.y).normalize();
        placeSetSun(liveSunDir, sky.uniforms.glow.value);
      }
      if (auroraLayer) { auroraLayer.object.rotation.y = sky.mesh.rotation.y; auroraLayer.update(timeSec); }
      placeUpdate?.(timeSec);
      critters.forEach(c => c.update(timeSec));
      layers.forEach(l => l.update(timeSec, 0.016));
      air.update(timeSec);
      for (const p of drifting) if (p.mesh.visible) stepPetal(p, 0.42);
      if (toon) toonSweep(scene);
      render();
      render();
      return canvas.toDataURL("image/png");
    },
    setCollage,
    setCarvedLabel(label?: string) {
      carvedLabel = (label ?? "").trim();
      applyCarvedLabel();
    },
    setInsetRight(px: number) {
      insetRight = Math.max(0, px);
      if (!motion) { insetNow = insetRight; placeCamera(); render(); }
    },
    open: openBox,
    turnPage() { turnPage(); },
    untieBouquet() { bouquetPhysics?.untie(); },
    retieBouquet() { bouquetPhysics?.retie(); },
    returnBouquetFlower() { bouquetPhysics?.returnFlower(); },
    restoreBouquetPetals() { bouquetPhysics?.restorePetals(); },
    look(yawDeg: number, tiltDeg: number) { look(THREE.MathUtils.degToRad(yawDeg), THREE.MathUtils.degToRad(tiltDeg)); },
    zoomBy,
    resetView,
    replay() {
      if (!motion || gift !== "roses" || !current || phase === "out") return;
      if (bouquetPhysics?.holdingFlower) { bouquetPhysics.returnFlower(); return; }
      if (bouquetPhysics?.state === "untied") { bouquetPhysics.retie(); return; }
      clearSprays();
      if (brokenGlass) resetGlassShatter(1.8);
      if (latest.popup && book) { packBook(); phase = "idle"; return; }
      if (latest.unbox) { packBox(latest); phase = "idle"; return; }
      // A flower that opened from a bud folds its petals back and opens again.
      if (current.bloom) { if (budAt > 0) budAt = boxNow(); else current.bloom.replay(); return; }
      if (collage) collageStart = boxNow() + 0.3;
      if (!latest.bursts?.length) return;
      growIn(false); burstAt = boxNow() + 0.15;
    },
    dispose() {
      worldDisposed = true;
      renderer.setAnimationLoop(null);
      if (bouquetPhysics) { bouquetPhysics.dispose(); bouquetPhysics = null; }
      if (impressionismStrokes) { impressionismStrokes.dispose(); impressionismStrokes = null; }
      placeDispose?.(); placeDispose = undefined;
      if (auroraLayer) { auroraLayer.object.removeFromParent(); auroraLayer.dispose(); auroraLayer = null; }
      airToken++; holdToken++; switchToken++; cancelPendingSwitch(); // (nothing waiting on a compile or switch comes in now)
      clearBox(); clearSprays(); scene.remove(boxGroup);
      if (collage) { collage.object.removeFromParent(); collage.dispose(); collage = null; }
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizer.disconnect(); watcher.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointermove", hover);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("contextmenu", noMenu);
      canvas.removeEventListener("pointermove", followMouse);
      canvas.removeEventListener("pointerleave", leaveMouse);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onSpectrumKey);
      window.removeEventListener("aphrodite:snapshot", onSnapshot);
      window.removeEventListener("aphrodite:capture", onCapture);
      window.removeEventListener("aphrodite:cinema", onCinema);
      clearSurroundings();
      if (current) disposeArrangement(current.group, kit);
      disposeArrangement(pedestal, kit);
      disposeArrangement(placeGroup, kit);
      studioSet.geometry.dispose();
      sky.dispose(); skyLight.dispose(); finish.dispose(); air.dispose();
      drifting.forEach(p => p.material?.dispose());
      loose.dispose(); shadowDisc.dispose(); contact.geometry.dispose(); contactMaterial.dispose();
      ground.geometry.dispose(); groundMaterial.dispose(); groundNoise.dispose();
      vanGoghShadowFloor.geometry.dispose(); vanGoghShadowMat.dispose();
      kit.dispose(); scene.environment?.dispose();
      renderer.dispose();
      // Explicitly release the WebGL context slot immediately so mobile Safari/Chrome never hits context-pool limits.
      try { renderer.getContext()?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* optional */ }
      canvas.width = 1; canvas.height = 1;
      canvas.remove();
    },
  };
}
