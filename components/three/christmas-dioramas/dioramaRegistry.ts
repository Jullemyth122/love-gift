// Unified Registry & Aphrodite GiftWorld Arrangement Adapter for the 12 Low-Poly Christmas Dioramas.
// All 12 dioramas are authored in Blender 5.1 (sculpted beveled geometry, BVH-baked raycast Ambient
// Occlusion vertex shading, merged static meshes for ~15 draw calls per scene, and named ANIM_* nodes)
// exported to `/models/christmas/*.glb` and loaded/cached cleanly via `glbDiorama.ts`.
import * as THREE from "three";
import type { ChristmasDioramaId, FlowerSpec } from "@/lib/flower-spec";
import { gardenFlower, picker, type Arrangement, type Kit } from "../arrangements";
import { random } from "../flora";
import { buildGlbDiorama } from "./glbDiorama";
import { buildPapercraftChristmasArrangement, type PapercraftSceneId } from "../papercraft/papercraftChristmas";
import type { DioramaInstance, DioramaProps } from "./types";

export type { DioramaInstance, DioramaProps };

export interface DioramaMeta {
  id: ChristmasDioramaId;
  number: string;
  name: string;
  title: string;
  indoor?: boolean;
  /** Signature 3/4 showcase yaw (radians) matching the Blender 5.1 studio presentation angle. */
  defaultYaw: number;
  /** Bottom plinth thickness in logical diorama units so the island sits cleanly at y = 0 when showBase=true. */
  baseLift: number;
  /** Approximate hero height in logical diorama units before async GLB mount so framing is stable immediately. */
  logicalHeight: number;
  build: (props?: DioramaProps) => DioramaInstance & { ready: Promise<void> };
}

export const DIORAMA_REGISTRY: Record<ChristmasDioramaId, DioramaMeta> = {
  cabin: {
    id: "cabin",
    number: "01",
    name: "Cozy Snowy Cabin",
    title: "A cozy snowy cabin diorama",
    defaultYaw: -Math.PI * 0.21,
    baseLift: 1.16,
    logicalHeight: 5.4,
    build: (props) => buildGlbDiorama("cabin", props),
  },
  plaza: {
    id: "plaza",
    number: "02",
    name: "Festive Village Plaza",
    title: "A festive village plaza diorama",
    defaultYaw: -Math.PI * 0.22,
    baseLift: 1.16,
    logicalHeight: 5.9,
    build: (props) => buildGlbDiorama("plaza", props),
  },
  sleigh: {
    id: "sleigh",
    number: "03",
    name: "Santa's Sleigh",
    title: "Santa's sleigh diorama",
    defaultYaw: -Math.PI * 0.20,
    baseLift: 1.16,
    logicalHeight: 3.4,
    build: (props) => buildGlbDiorama("sleigh", props),
  },
  fireplace: {
    id: "fireplace",
    number: "04",
    name: "Holiday Fireplace",
    title: "A holiday fireplace diorama",
    indoor: true,
    defaultYaw: -Math.PI * 0.24,
    baseLift: 0.80,
    logicalHeight: 4.9,
    build: (props) => buildGlbDiorama("fireplace", props),
  },
  train: {
    id: "train",
    number: "05",
    name: "Winter Steam Train",
    title: "A winter steam train diorama",
    defaultYaw: -Math.PI * 0.21,
    baseLift: 1.16,
    logicalHeight: 4.8,
    build: (props) => buildGlbDiorama("train", props),
  },
  gingerbreadCottage: {
    id: "gingerbreadCottage",
    number: "06",
    name: "Gingerbread Cottage",
    title: "A gingerbread cottage diorama",
    defaultYaw: -Math.PI * 0.21,
    baseLift: 1.16,
    logicalHeight: 5.4,
    build: (props) => buildGlbDiorama("gingerbreadCottage", props),
  },
  market: {
    id: "market",
    number: "07",
    name: "Christmas Market",
    title: "A Christmas market diorama",
    defaultYaw: -Math.PI * 0.22,
    baseLift: 1.16,
    logicalHeight: 4.4,
    build: (props) => buildGlbDiorama("market", props),
  },
  skatingPond: {
    id: "skatingPond",
    number: "08",
    name: "Ice Skating Pond",
    title: "An ice skating pond diorama",
    defaultYaw: -Math.PI * 0.22,
    baseLift: 1.16,
    logicalHeight: 4.4,
    build: (props) => buildGlbDiorama("skatingPond", props),
  },
  workshop: {
    id: "workshop",
    number: "09",
    name: "Santa's Workshop",
    title: "Santa's workshop diorama",
    indoor: true,
    defaultYaw: -Math.PI * 0.22,
    baseLift: 1.16,
    logicalHeight: 5.4,
    build: (props) => buildGlbDiorama("workshop", props),
  },
  windmillBakery: {
    id: "windmillBakery",
    number: "10",
    name: "Windmill & Bakery",
    title: "A windmill & bakery diorama",
    defaultYaw: -Math.PI * 0.21,
    baseLift: 1.16,
    logicalHeight: 6.0,
    build: (props) => buildGlbDiorama("windmillBakery", props),
  },
  nutcracker: {
    id: "nutcracker",
    number: "11",
    name: "Nutcracker Guard",
    title: "A nutcracker guard diorama",
    defaultYaw: -Math.PI * 0.20,
    baseLift: 1.16,
    logicalHeight: 4.9,
    build: (props) => buildGlbDiorama("nutcracker", props),
  },
  iglooCamp: {
    id: "iglooCamp",
    number: "12",
    name: "Winter Camp & Igloo",
    title: "A winter camp & igloo diorama",
    defaultYaw: -Math.PI * 0.21,
    baseLift: 1.16,
    logicalHeight: 4.3,
    build: (props) => buildGlbDiorama("iglooCamp", props),
  },
  gingerbreadBaker: {
    id: "gingerbreadBaker",
    number: "13",
    name: "Gingerbread Cookie Table",
    title: "A gingerbread cookie table",
    indoor: true,
    defaultYaw: 0.08,
    baseLift: 0.0,
    logicalHeight: 3.85,
    build: (props) => buildGlbDiorama("gingerbreadBaker", props),
  },
  papercraftSantaSleigh: {
    id: "papercraftSantaSleigh",
    number: "14",
    name: "Papercraft Flying Reindeer & Santa",
    title: "A papercraft Santa & flying reindeer diorama",
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 3.4,
    build: (props) => buildGlbDiorama("sleigh", props),
  },
  papercraftSantaFlowers: {
    id: "papercraftSantaFlowers",
    number: "15",
    name: "Papercraft Santa's Flower Garden",
    title: "A papercraft Santa & Christmas flowers diorama",
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 2.8,
    build: (props) => buildGlbDiorama("workshop", props),
  },
  papercraftSnowVillage: {
    id: "papercraftSnowVillage",
    number: "16",
    name: "Papercraft Christmas Village",
    title: "A papercraft Christmas flower village",
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 2.8,
    build: (props) => buildGlbDiorama("cabin", props),
  },
  papercraftFlowerTree: {
    id: "papercraftFlowerTree",
    number: "17",
    name: "Papercraft Floral Christmas Tree",
    title: "A papercraft floral Christmas tree",
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 3.7,
    build: (props) => buildGlbDiorama("plaza", props),
  },
  papercraftFloralBouquet: {
    id: "papercraftFloralBouquet",
    number: "18",
    name: "Papercraft Flower Garden",
    title: "A papercraft flower garden",
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 2.6,
    build: (props) => buildGlbDiorama("cabin", props),
  },
  papercraftCozyHome: {
    id: "papercraftCozyHome",
    number: "19",
    name: "Papercraft Cozy Christmas Home",
    title: "Inside a papercraft Christmas house",
    indoor: true,
    defaultYaw: 0,
    baseLift: 0,
    logicalHeight: 4.65,
    build: (props) => buildGlbDiorama("fireplace", props),
  },
};

/** Builds any of the 12 Blender 5.1 Low-Poly Christmas Dioramas by ID with unified transform & `showBase` options. */
export function buildChristmasDiorama(id: ChristmasDioramaId, props: DioramaProps = {}): DioramaInstance & { ready: Promise<void> } {
  const entry = DIORAMA_REGISTRY[id] ?? DIORAMA_REGISTRY.cabin;
  return entry.build(props);
}

/**
 * Mounts any of the 12 Blender 5.1 Low-Poly Christmas Dioramas cleanly into Aphrodite's `GiftWorld` Arrangement
 * pipeline, supporting optional petite named flowers nestled along the foreground snow edge, robots/snowman/pets
 * standing cleanly in front, and selective warm bloom on emissive windows, lanterns, fires, and stars.
 */
export function christmasDioramaArrangement(spec: FlowerSpec, kit: Kit): Arrangement {
  const id: ChristmasDioramaId = spec.diorama ?? "cabin";
  // Handcrafted 100% procedural Pop-Up Papercraft Christmas × Floral Worlds (xikhar/papercraft engine!)
  if (id.startsWith("papercraft")) {
    return buildPapercraftChristmasArrangement(spec, id as PapercraftSceneId);
  }
  const meta = DIORAMA_REGISTRY[id] ?? DIORAMA_REGISTRY.cabin;
  const isBaker = id === "gingerbreadBaker";
  const DIORAMA_SCALE = isBaker ? 0.58 : 0.44;
  // Every non-popup Christmas diorama sits seamlessly in its continuous environment (outdoor snowfield or procedural Christmas house).
  const inWorld = !spec.popup;
  const showBase = !spec.popup && !inWorld && !isBaker;
  const baseY = showBase ? meta.baseLift * DIORAMA_SCALE : (isBaker ? 0 : (meta.indoor ? 0.04 : 0));

  const group = new THREE.Group();
  const diorama = buildChristmasDiorama(id, {
    position: [0, baseY, 0],
    rotation: [0, meta.defaultYaw, 0],
    scale: DIORAMA_SCALE,
    showBase,
  });
  group.add(diorama.object);

  const rnd = random(spec.seed ^ 0x5c3a9);
  const pick = picker(spec);
  const accent = pick(0).tone;
  const robots = spec.creatures.some((c) => c.kind === "robot");
  const blooms: THREE.Object3D[] = [diorama.object];

  // When the user explicitly names flowers alongside any Christmas scene (e.g. "Cozy snowy cabin with red roses"),
  // grow realistic small full-body garden flowers (slender stem + leaves + delicate bloom, proportioned to a house)
  // clustered cleanly along the front snow edge with zero overlap against fences, lamps, or characters.
  const n = spec.count;
  const frontCast = robots || spec.creatures.some((c) => c.species === "Snowman");
  if (n > 0) {
    const count = Math.min(n, 11);
    const flowerGroup = new THREE.Group();
    const ringR = inWorld ? (frontCast ? 2.68 : 2.48) : (frontCast ? 2.02 : 1.96);
    const span = Math.min(1.62, Math.max(0.38, (count - 1) * 0.24));
    for (let i = 0; i < count; i++) {
      const { kind, tone, form } = pick(i);
      const variant = kind === "rose" ? (rnd() < 0.75 ? 1 : 0) : 0;
      const h = (inWorld ? 0.22 : 0.19) + rnd() * 0.09;
      const lean = (rnd() - 0.5) * 0.03;
      const plant = gardenFlower(kit, kind, tone, variant, form, h, lean);
      const a = frontCast
        ? (i % 2 ? 1 : -1) * (0.58 + Math.floor(i / 2) * 0.18)
        : count === 1 ? 0 : -span * 0.5 + (i / (count - 1)) * span;
      const rJitter = (rnd() - 0.5) * 0.16;
      const fx = Math.sin(a) * (ringR + rJitter);
      const fz = Math.cos(a) * (ringR + rJitter);
      plant.group.position.set(fx, baseY, fz);
      plant.group.rotation.y = a * 0.4 + (rnd() - 0.5) * 0.65;
      flowerGroup.add(plant.group);
      blooms.push(plant.group);
    }
    group.add(flowerGroup);
  }

  const height = Math.max(2.15, meta.logicalHeight * DIORAMA_SCALE + baseY);
  const night = spec.sky === "night";

  return {
    group,
    base: 0,
    floats: showBase && !frontCast,
    pedestal: false,
    ready: diorama.ready,
    view: isBaker
      ? {
          // Zoomed-in hero framing centered tightly on the waving Gingerbread Man & cookie table inside the cozy procedural house!
          above: 1.46,
          distance: robots ? 6.2 : 4.85,
          elevation: 0.78,
          radius: robots ? 2.35 : 1.85,
        }
      : {
          above: height * (inWorld ? 0.36 : 0.44),
          distance: robots ? 9.5 : (inWorld ? 8.45 : 7.9),
          elevation: inWorld ? 0.92 : 1.48,
          radius: robots ? 3.1 : 2.7,
        },
    frame: isBaker
      ? {
          top: height + 0.16,
          minX: -1.65,
          maxX: 1.65,
          front: 1.45 + (robots ? 1.1 : 0.12),
        }
      : {
          top: height + (showBase && !frontCast ? 0.35 : 0.12),
          minX: -2.7,
          maxX: 2.7,
          front: 2.7 + (robots ? 1.25 : 0.15),
        },
    pitch: isBaker ? 0.28 : (inWorld ? 0.23 : 0.40),
    blooms,
    spots: [],
    accent,
    top: new THREE.Vector3(0, height, 0),
    animate: (t) => {
      diorama.update(t);
    },
    glow: {
      strength: isBaker ? (night ? 0.38 : 0.26) : (night ? 0.34 : 0.24),
      radius: 0.36,
      threshold: night ? 0.93 : 0.98,
    },
  };
}
