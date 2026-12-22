// AAA Handcrafted Pop-Up Papercraft Christmas × Floral Worlds for Aphrodite
// (inspired by xikhar/papercraft physical cut-paper craft & macro pop-up photography).
// Five dense, wide (48×48 printed cardstock page, 95–130 layered cut-paper pieces each)
// procedural worlds that dynamically bloom in ANY named Aphrodite flower & color:
//   1. papercraftSantaSleigh   — Flying 3D paper Santa + ornate baroque sleigh + 4 prancing 3D reindeer soaring over a wide glowing snow valley
//   2. papercraftSantaFlowers  — 3D paper Santa holding a giant layered flower bouquet before a glowing conservatory & floral arch
//   3. papercraftSnowVillage   — Cozy folded-paper Alpine village + bakery + campfire + skating pond + Santa & reindeer
//   4. papercraftFlowerTree    — Towering 6-tier slotted floral Christmas tree + 12 real 3D folded gift boxes + campfire & Santa
//   5. papercraftFloralBouquet — Sunlit pop-up paper flower paradise with Victorian conservatory, floral archways & lush grass meadows
import * as THREE from "three";
import type { FlowerSpec } from "@/lib/flower-spec";
import type { Arrangement } from "../arrangements";
import {
  createPaperMaterial,
  foldedGiftBox,
  getPaperStock,
  makeCard,
  PAPER_LIGHT,
  paperHinge,
  paperShape,
  prng,
  shadePaper,
  type PaperHinge,
  type Pt2,
} from "./paperKit";
import {
  buildPaperPalette,
  makeKirigamiAtmosphere,
  makePaperCampfire3D,
  makePaperCottage3D,
  makePaperFlowerCluster,
  makePaperFlyingRig,
  makePaperGrassTuft,
  makePaperGroundPage,
  makePaperHeartStems3D,
  makePaperHeroGiftBox3D,
  makePaperHorizonHills,
  makePaperReindeer3D,
  makePaperSanta3D,
  makePaperStoryProp,
  makePaperTree3D,
  paintPaperBlossom,
  type PapercraftSceneId,
  type PaperPalette,
} from "./papercraftAssets";
import { buildPapercraftCozyHomeScene } from "./papercraftHome";

export type { PapercraftSceneId };

function clonePaperProp(proto: THREE.Object3D): THREE.Object3D {
  const c = proto.clone(true);
  // Prototypes are already unfolded at rest (p=1); clear follow closure on clones so hinges never cross-mutate.
  c.traverse((o) => {
    if (o.userData?.follow) {
      o.userData = { ...o.userData };
      delete o.userData.follow;
    }
  });
  return c;
}

function makeSnowdriftBank(pal: PaperPalette, w: number, h: number, seed: number): THREE.Mesh {
  const r = prng(seed);
  const pts = paperShape.mound(r, w, h, 7, 0.14, 34);
  const col = pal.winter ? pal.snow : pal.grassLight;
  return makeCard(pts, {
    thickness: 0.044,
    seed,
    back: "mirror",
    baseColorHint: col,
    paint(P) {
      P.gradient(shadePaper(col, -0.14), col, true);
      if (pal.winter) {
        P.layer((ctx) => {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.ellipse(0, h * 0.72, w * 0.34, h * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.7, shadow: 0.45, lip: 1.1 });
      }
    },
  });
}

export function buildPapercraftChristmasArrangement(
  spec: FlowerSpec,
  variant: PapercraftSceneId,
): Arrangement {
  const pal: PaperPalette = buildPaperPalette(spec, variant);
  const r = prng(spec.seed * 31 + variant.length * 137);

  // Sync dead-matte Lambert paper shadow leak & back-lit translucency to this scene's sky/time!
  PAPER_LIGHT.leak.value.set(
    variant === "papercraftCozyHome"
      ? (pal.night ? "#6a4836" : pal.sunset ? "#8f5f42" : "#7d644f")
      : pal.shadowLeak,
  );
  PAPER_LIGHT.wrap.value = variant === "papercraftCozyHome" ? (pal.night ? 0.32 : 0.24) : pal.night ? 0.24 : 0.32;
  PAPER_LIGHT.trans.value = variant === "papercraftCozyHome" ? (pal.night ? 0.22 : 0.18) : pal.night ? 0.16 : 0.28;
  PAPER_LIGHT.transTint.value.set(
    variant === "papercraftCozyHome"
      ? (pal.night ? "#ffd494" : pal.sunset ? "#f2aa6b" : "#f5dca8")
      : pal.night ? "#ffcb80" : pal.sunset ? "#ffb87a" : "#ffe0a8",
  );

  // Dedicated Grand Expanded Enclosed 4-Wall + Beamed-Ceiling Indoor Papercraft House Living Room!
  // Generous zoom-out (up to 1.42x) lets you admire the ENTIRE cat, dog, fringed rug, armchair, ottoman,
  // bay window, fireplace, towering tree, gifts, nutcracker & bookshelf while staying 100% inside the 4 walls!
  if (variant === "papercraftCozyHome") {
    const home = buildPapercraftCozyHomeScene(spec, pal, spec.seed + 19, spec.homeGender === "girl" ? "girl" : undefined);
    const hasRobots = spec.creatures.some((c) => c.kind === "robot");
    return {
      group: home.group,
      base: 0,
      floats: false,
      pedestal: false,
      noAO: true,
      view: {
        above: 1.74,
        distance: hasRobots ? 9.2 : 8.85,
        elevation: 0.56,
        radius: 3.4,
      },
      frame: {
        top: 4.95,
        minX: -4.75,
        maxX: 4.75,
        front: 2.35,
      },
      pitch: 0.068,
      cameraLimits: {
        minZoom: 0.45,
        maxZoom: 1.50,
        maxTurn: THREE.MathUtils.degToRad(22),
        minTilt: THREE.MathUtils.degToRad(-4),
        maxTilt: THREE.MathUtils.degToRad(10),
        panScale: 0.48,
        maxDistance: 15.2,
      },
      blooms: [],
      spots: [],
      accent: pal.accentTone,
      top: new THREE.Vector3(0, 5.15, 0),
      animate(t: number) {
        home.update(t);
        for (const pl of home.pointLights) {
          pl.light.intensity = pl.base * (0.94 + 0.06 * Math.sin(t * 4.8 + pl.phase));
        }
      },
      glow: {
        strength: pal.night ? 0.38 : 0.16,
        radius: 0.38,
        threshold: pal.night ? 0.92 : 1.12,
      },
    };
  }

  const group = new THREE.Group();
  const hinges: PaperHinge[] = [];
  const updaters: ((t: number) => void)[] = [];
  const pointLights: { light: THREE.PointLight; base: number; phase: number }[] = [];

  const addPop = (
    obj: THREE.Object3D,
    x: number,
    z: number,
    yaw = 0,
    opts?: { y?: number; delay?: number; swayAmp?: number; scale?: number },
  ) => {
    if (opts?.scale && opts.scale !== 1) obj.scale.multiplyScalar(opts.scale);
    const dist = Math.hypot(x, z);
    const delay = opts?.delay ?? Math.min(0.65, 0.04 + dist * 0.045);
    const h = paperHinge(obj, {
      x,
      z,
      y: opts?.y ?? 0,
      yaw,
      delay,
      swayAmp: opts?.swayAmp ?? 0.016,
      swaySpeed: 1.15 + r() * 0.65,
      phase: r() * Math.PI * 2,
    });
    group.add(h.group);
    hinges.push(h);
    return h;
  };

  const addWarmLight = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => {
    const pl = new THREE.PointLight(color, intensity, distance, 1.85);
    pl.position.set(x, y, z);
    group.add(pl);
    pointLights.push({ light: pl, base: intensity, phase: r() * Math.PI * 2 });
  };

  // 1. Wide 48×48 Printed Fibrous Cardstock Ground Page + Layered Curved Horizon Paper Hills!
  const groundPage = makePaperGroundPage(pal, variant, spec.seed + 11);
  group.add(groundPage);

  const horizonHills = makePaperHorizonHills(pal, spec.seed + 23);
  group.add(horizonHills);

  // 2. Handcrafted Prototype Pools (strict architectural scale: 4.0-unit houses, 1.26-unit doors, 0.91-unit Santa, 0.73-unit Reindeer, knee-high flowers!)
  const pineProtos = [0, 1, 2, 3].map((i) => makePaperTree3D(pal, "pine", 2.95 + i * 0.40, spec.seed + 100 + i * 19));
  const blossomProtos = [0, 1, 2].map((i) => makePaperTree3D(pal, "blossom", 2.75 + i * 0.32, spec.seed + 200 + i * 23));
  const grassProtos = [0, 1, 2, 3].map((i) => makePaperGrassTuft(pal, spec.seed + 300 + i * 17, 0.50 + (i % 2) * 0.12));
  const flowerProtos = [0, 1, 2, 3].map((i) => makePaperFlowerCluster(pal, 0.30 + (i % 3) * 0.04, spec.seed + 400 + i * 29, i === 0));
  const driftProtos = [0, 1, 2].map((i) => makeSnowdriftBank(pal, 2.4 + i * 0.40, 0.46 + i * 0.10, spec.seed + 500 + i * 31));
  const lanternProto = makePaperStoryProp(pal, "lantern", spec.seed + 580);
  const fenceProto = makePaperStoryProp(pal, "fence", spec.seed + 590);

  const placePine = (x: number, z: number, sc = 1, yaw = (r() - 0.5) * 0.8) => {
    const p = clonePaperProp(pineProtos[Math.floor(r() * pineProtos.length)]);
    addPop(p, x, z, yaw, { scale: sc, swayAmp: 0.014 });
  };
  const placeBlossom = (x: number, z: number, sc = 1, yaw = (r() - 0.5) * 0.8) => {
    const p = clonePaperProp(blossomProtos[Math.floor(r() * blossomProtos.length)]);
    addPop(p, x, z, yaw, { scale: sc, swayAmp: 0.016 });
  };
  const placeGrass = (x: number, z: number, sc = 1, yaw = (r() - 0.5) * 0.9) => {
    const p = clonePaperProp(grassProtos[Math.floor(r() * grassProtos.length)]);
    addPop(p, x, z, yaw, { scale: sc, swayAmp: 0.024 });
  };
  const placeFlower = (x: number, z: number, sc = 1, yaw = (r() - 0.5) * 0.8) => {
    const p = clonePaperProp(flowerProtos[Math.floor(r() * flowerProtos.length)]);
    addPop(p, x, z, yaw, { scale: sc, swayAmp: 0.022 });
  };
  const placeDrift = (x: number, z: number, yaw = 0, sc = 1) => {
    const p = clonePaperProp(driftProtos[Math.floor(r() * driftProtos.length)]);
    addPop(p, x, z, yaw, { scale: sc, swayAmp: 0.006 });
  };
  const placeLantern = (x: number, z: number, yaw = 0) => {
    const p = clonePaperProp(lanternProto);
    // Tall Victorian streetlamp: 2.85 × 0.98 ≈ 2.80 units tall (~3/4 of the 3.90-unit cottages!)
    addPop(p, x, z, yaw, { scale: 0.98, swayAmp: 0.006 });
  };
  const placeFence = (x: number, z: number, yaw = 0) => {
    const p = clonePaperProp(fenceProto);
    addPop(p, x, z, yaw, { scale: 0.78, swayAmp: 0.005 });
  };

  // Helper: dense outer forest & LUSH WIDE CUT-PAPER FLOWER FIELDS across ALL 5 scenes!
  // Field flowers bloom abundantly across the snow/meadow fields (NOT on trees!), safely clear of cottages & plaza props.
  const populateOuterRing = (style: "winter" | "meadow") => {
    const ringCount = 26;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2 + (r() - 0.5) * 0.14;
      if (Math.sin(a) > 0.72 && Math.abs(Math.cos(a)) < 0.52) continue;
      const rad = 6.9 + (i % 3) * 1.55 + r() * 0.9;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const sc = 0.92 + r() * 0.42;
      if (style === "meadow") {
        if (i % 3 === 0) placePine(x, z, sc * 0.92);
        else placeBlossom(x, z, sc * 1.05);
      } else {
        if (i % 4 === 0) placeBlossom(x, z, sc * 0.92);
        else placePine(x, z, sc);
      }
    }

    // Keep flowers strictly clear of every cottage/conservatory footprint & center plaza!
    const isBlockedByHouseOrPlaza = (x: number, z: number): boolean => {
      // Central village plaza / campfire / character stage
      if (Math.abs(x) < 2.15 && z > -2.2 && z < 2.25) return true;
      // Left & right cottages (conservatively covers all 5 layout variants!)
      if (x < -1.8 && x > -5.95 && z < 0.25 && z > -3.55) return true;
      if (x > 1.8 && x < 5.95 && z < 0.25 && z > -3.55) return true;
      // Rear conservatory / centerpiece tree footprint
      if (Math.abs(x) < 2.45 && z < -1.15 && z > -5.35) return true;
      return false;
    };

    const placedFlowers: [number, number][] = [];
    const tryPlaceFieldFlower = (x: number, z: number, sc: number, yaw?: number) => {
      if (isBlockedByHouseOrPlaza(x, z)) return false;
      for (const [px, pz] of placedFlowers) {
        if (Math.hypot(x - px, z - pz) < 0.62) return false;
      }
      placedFlowers.push([x, z]);
      placeFlower(x, z, sc, yaw ?? (r() - 0.5) * 0.9);
      return true;
    };

    // 1. Lush visible foreground & mid-field flower banks flanking left, right & front of the scene!
    const fgBands: [number, number, number, number, number][] = [
      // [xMin, xMax, zMin, zMax, count]
      [-5.8, -2.0, 0.55, 4.35, 16],  // Left snowy/meadow flower field
      [2.0, 5.8, 0.55, 4.35, 16],    // Right snowy/meadow flower field
      [-4.6, 4.6, 2.35, 4.95, 18],   // Sweeping front foreground flower meadow
      [-8.6, -5.6, -4.4, 3.8, 12],   // Outer left rolling field
      [5.6, 8.6, -4.4, 3.8, 12],     // Outer right rolling field
    ];
    for (const [x0, x1, z0, z1, n] of fgBands) {
      let placed = 0;
      for (let attempt = 0; attempt < n * 4 && placed < n; attempt++) {
        const x = x0 + r() * (x1 - x0);
        const z = z0 + r() * (z1 - z0);
        const sc = (style === "meadow" ? 0.96 : 0.92) + r() * 0.36;
        if (tryPlaceFieldFlower(x, z, sc)) placed++;
      }
    }

    // 2. Botanical grass tufts woven naturally between the field flowers!
    const grassCount = style === "meadow" ? 36 : 26;
    for (let i = 0; i < grassCount; i++) {
      const a = (i / grassCount) * Math.PI * 2 + r() * 0.25;
      const rad = 2.6 + r() * 5.6;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (isBlockedByHouseOrPlaza(x, z)) continue;
      placeGrass(x, z, 0.85 + r() * 0.35, (r() - 0.5) * 1.2);
    }

    placeDrift(-4.2, 3.8, 0.36, 0.95);
    placeDrift(4.3, 3.7, -0.38, 0.95);
    placeGrass(-2.95, 3.15, 0.95, 0.25);
    placeGrass(3.05, 3.10, 0.95, -0.28);
  };

  // Optional prompt-driven centerpieces: Hero Christmas Gift Box overflowing with flowers OR Twin-Stem Heart!
  const placeSpecialPromptPieces = (cx: number, cz: number) => {
    if (pal.presentDesign) {
      const heroBox = makePaperHeroGiftBox3D(pal, spec.seed + 711);
      addPop(heroBox, cx, cz, -0.26, { delay: 0.10, swayAmp: 0.005 });
    }
    if (pal.hasHeartStems) {
      const heart = makePaperHeartStems3D(pal, spec.seed + 733);
      addPop(heart, pal.presentDesign ? cx + 0.85 : cx, cz - 0.05, 0.06, { delay: 0.12, scale: 0.88, swayAmp: 0.012 });
    }
  };

  // -------------------------------------------------------------------------
  // 3. COMPOSE EACH OF THE 5 AAA HANDCRAFTED PAPERCRAFT WORLDS
  //    Real-World Architectural Ruler:
  //      · Cottages: 3.90–4.05u tall (wall eaves 2.35u, front door 1.26u)
  //      · Victorian Streetlamps: 2.80u tall (~3/4 of house height!)
  //      · Floral Archway: 2.30u tall (matches cottage eaves)
  //      · Adult Santa (with hat): 1.15u tall (~91% of the 1.26u front door!)
  //      · Village Signpost: 1.15u tall
  //      · Reindeer (to antlers): 0.89u tall | Snowman (with hat): 0.86u tall
  //      · Campfire: 0.69u | Picket Fence: 0.44u | Flowers & Gifts: 0.24–0.42u
  // -------------------------------------------------------------------------
  if (variant === "papercraftSantaSleigh") {
    // HERO: Ornate 3D Box-Folded Santa Sleigh + Santa + 4 Prancing Reindeer angled slightly toward the viewer (3/4 hero view!)
    // Continuously dropping handcrafted folded-paper gift boxes + spreading cut-paper blossoms & petals onto the snowy courtyard!
    const RIG_SCALE = 0.62;
    const sleighPoseAt = (time: number) => {
      const orbit = Math.sin(time * 0.42);
      const x = -0.28 + orbit * 1.15;
      const y = 2.86 + Math.sin(time * 1.25) * 0.18;
      const z = -0.45 + Math.cos(time * 0.42) * 0.42 - 0.12;
      // Angled ~-26° toward the viewer (+Z) so Santa's face, sleigh dashboard & Rudolph glance slightly toward us!
      const rotY = -0.46 + Math.cos(time * 0.42) * 0.14;
      const rotZ = Math.cos(time * 1.25) * 0.05;
      return { x, y, z, rotY, rotZ };
    };
    // Exact world-space launch point of the rear gift & flower cargo bay on Santa's moving sleigh!
    const sleighCargoPosAt = (time: number, localOffX = -0.95, localOffY = 0.46, localOffZ = 0) => {
      const p = sleighPoseAt(time);
      const lx = localOffX * RIG_SCALE;
      const ly = localOffY * RIG_SCALE;
      const lz = localOffZ * RIG_SCALE;
      const cy = Math.cos(p.rotY);
      const sy = Math.sin(p.rotY);
      return {
        x: p.x + lx * cy + lz * sy,
        y: p.y + ly,
        z: p.z - lx * sy + lz * cy,
      };
    };

    const flyingRig = makePaperFlyingRig(pal, spec.seed + 10);
    flyingRig.group.scale.setScalar(RIG_SCALE);
    const initPose = sleighPoseAt(0);
    flyingRig.group.position.set(initPose.x, initPose.y, initPose.z);
    flyingRig.group.rotation.set(0, initPose.rotY, initPose.rotZ);
    group.add(flyingRig.group);
    addWarmLight(0.0, 3.25, 0.2, "#ffe296", pal.night ? 1.55 : 0.85, 10.5);

    // Avoid dropping gifts directly into the campfire, snowman, signpost, sled, or Victorian streetlamps!
    const pushClearOfCourtyardProps = (lx: number, lz: number): [number, number] => {
      let x = THREE.MathUtils.clamp(lx, -1.95, 1.95);
      let z = THREE.MathUtils.clamp(lz, -0.05, 2.25);
      const blockers: [number, number, number][] = [
        [0.12, 0.55, 0.86],   // campfire
        [-1.65, 0.15, 0.68],  // snowman
        [1.85, 0.05, 0.65],   // signpost
        [-0.88, 0.65, 0.60],  // firewood
        [1.32, 0.72, 0.60],   // sled
        [-2.25, 0.85, 0.64],  // left streetlamp
        [2.35, 0.80, 0.64],   // right streetlamp
      ];
      for (let pass = 0; pass < 2; pass++) {
        for (const [bx, bz, minR] of blockers) {
          const dx = x - bx;
          const dz = z - bz;
          const dist = Math.hypot(dx, dz);
          if (dist < minR) {
            const ang = dist > 0.001 ? Math.atan2(dz, dx) : 1.1;
            x = bx + Math.cos(ang) * (minR + 0.08);
            z = bz + Math.sin(ang) * (minR + 0.08);
          }
        }
      }
      return [THREE.MathUtils.clamp(x, -2.05, 2.05), THREE.MathUtils.clamp(z, -0.05, 2.35)];
    };

    // A. 7 Staggered Handcrafted Folded-Paper Gift Boxes Falling Continuously from Santa's Sleigh onto the Snow Surface!
    //    ZERO teleporting: pop-out from moving sleigh -> gravity drop -> crisp 2-hop surface bounce + paper star puff -> rest -> smooth spin-vanish -> loop!
    const GIFT_COUNT = 7;
    const GIFT_PERIOD = 6.6;
    const dropBoxColors = [pal.crimson, pal.pineMid, pal.flowerLead, "#355d96", pal.flowerGold, pal.wrapColor, "#b8456c"];
    const dropRibColors = [pal.flowerGold, pal.cream, pal.ribbonColor, pal.cream, pal.crimson, pal.flowerGold, pal.cream];

    const shadowGeo = new THREE.CircleGeometry(0.20, 16);
    const puffStarPts: Pt2[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = i % 2 === 0 ? 0.075 : 0.032;
      puffStarPts.push([Math.cos(a) * rad, Math.sin(a) * rad + 0.075]);
    }
    const puffProto = makeCard(puffStarPts, {
      thickness: 0.014,
      seed: spec.seed + 601,
      back: "mirror",
      folds: [],
      noShadow: true,
      baseColorHint: pal.snow,
      glowColor: "#ffe596",
      glowIntensity: 1.5,
      paint(P) {
        P.glowPane((ctx) => {
          ctx.fillRect(P.box.x0 - 0.04, P.box.y0 - 0.04, P.box.w + 0.08, P.box.h + 0.08);
        }, "#fff3c4");
      },
    });

    interface FallingGiftEntry {
      box: THREE.Group;
      shadow: THREE.Mesh;
      shadowMat: THREE.MeshBasicMaterial;
      puffs: THREE.Object3D[];
      offset: number;
      spinX: number;
      spinZ: number;
      landYaw: number;
      seedBase: number;
    }
    const fallingGifts: FallingGiftEntry[] = [];
    for (let i = 0; i < GIFT_COUNT; i++) {
      const gw = 0.24 + (i % 3) * 0.035;
      const gh = 0.22 + ((i + 1) % 3) * 0.045;
      const gd = 0.24 + ((i + 2) % 2) * 0.035;
      const box = foldedGiftBox(gw, gh, gd, dropBoxColors[i % dropBoxColors.length], dropRibColors[i % dropRibColors.length], spec.seed + 620 + i * 13);
      group.add(box);

      const shadowMat = new THREE.MeshBasicMaterial({
        color: pal.night ? "#1f2b48" : "#5e7294",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.004;
      group.add(shadow);

      const puffs: THREE.Object3D[] = [];
      for (let k = 0; k < 4; k++) {
        const pf = clonePaperProp(puffProto);
        pf.visible = false;
        group.add(pf);
        puffs.push(pf);
      }

      fallingGifts.push({
        box,
        shadow,
        shadowMat,
        puffs,
        offset: (i / GIFT_COUNT) * GIFT_PERIOD + 1.15,
        spinX: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.45),
        spinZ: (i % 3 === 0 ? -1 : 1) * (1.5 + (i % 2) * 0.55),
        landYaw: ((i * 1.17) % (Math.PI * 2)) - Math.PI,
        seedBase: spec.seed + 700 + i * 29,
      });
    }

    // B. 26 Spreading Cut-Paper Blossoms & Fluttering Paper Petals Drifting Down Below Santa's Sleigh!
    //    Strictly centered around (0,0) so laying flat on snow NEVER dips below y=0 or Z-fights!
    const stock = getPaperStock();
    const miniBloomProtos = pal.bloomStyles.map((bs, bi) => {
      const bPts: Pt2[] = [];
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const rad = 0.13 + (k % 2 === 0 ? 0.025 : -0.01);
        bPts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      return makeCard(bPts, {
        thickness: 0.016,
        seed: spec.seed + 750 + bi * 11,
        back: "mirror",
        folds: [],
        noShadow: true,
        baseColorHint: bs.color,
        paint(P) {
          P.fill(shadePaper(bs.color, -0.10));
          paintPaperBlossom(P, 0, 0, 0.125, bs.color, bs.center, 6, bi * 0.6, bs);
        },
      });
    });

    const showerPetalPts: Pt2[] = [
      [0, -0.105], [0.08, -0.055], [0.09, 0.045], [0, 0.105], [-0.09, 0.045], [-0.08, -0.055],
    ];
    const showerPetalGeo = new THREE.ShapeGeometry(new THREE.Shape(showerPetalPts.map(([x, y]) => new THREE.Vector2(x, y))));
    const showerPetalMats = pal.bloomStyles.map((bs) => {
      const m = createPaperMaterial({ color: bs.color, map: stock.map, side: THREE.DoubleSide });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -1;
      return m;
    });

    interface FallingFloralEntry {
      mesh: THREE.Object3D;
      isBloom: boolean;
      offset: number;
      period: number;
      baseScale: number;
      seedBase: number;
      swayAmp: number;
      swayFreq: number;
      restY: number;
    }
    const fallingFlorals: FallingFloralEntry[] = [];
    const FLORAL_COUNT = 26;
    for (let i = 0; i < FLORAL_COUNT; i++) {
      const isBloom = i < 10;
      const mesh: THREE.Object3D = isBloom
        ? clonePaperProp(miniBloomProtos[i % miniBloomProtos.length])
        : new THREE.Mesh(showerPetalGeo, showerPetalMats[i % showerPetalMats.length]);
      group.add(mesh);
      const period = isBloom ? 5.8 + (i % 3) * 0.55 : 5.0 + (i % 4) * 0.45;
      fallingFlorals.push({
        mesh,
        isBloom,
        offset: (i / FLORAL_COUNT) * period + 0.85,
        period,
        baseScale: isBloom ? 0.72 + (i % 3) * 0.14 : 0.78 + (i % 4) * 0.16,
        seedBase: spec.seed + 830 + i * 19,
        swayAmp: 0.24 + (i % 4) * 0.10,
        swayFreq: 1.55 + (i % 3) * 0.45,
        // Stagger rest height cleanly per piece so zero blossoms/petals ever Z-fight with snow or each other!
        restY: 0.026 + (i % 7) * 0.0045,
      });
    }

    updaters.push((t) => {
      flyingRig.update(t);
      const pose = sleighPoseAt(t);
      flyingRig.group.position.set(pose.x, pose.y, pose.z);
      flyingRig.group.rotation.y = pose.rotY;
      flyingRig.group.rotation.z = pose.rotZ;

      // Update each falling folded-paper gift box with zero-teleport 5-phase physics & non-overlapping landing zones!
      const giftSectors: [number, number][] = [
        [-1.35, 1.45], [-0.55, 1.75], [0.55, 1.78], [1.42, 1.48],
        [-1.12, -0.02], [0.95, -0.02], [0.02, 2.08],
      ];
      fallingGifts.forEach((fg, idx) => {
        const total = t + fg.offset;
        const cycle = Math.floor(total / GIFT_PERIOD);
        const age = total - cycle * GIFT_PERIOD;
        const launchT = cycle * GIFT_PERIOD - fg.offset;

        // Deterministic launch point right inside Santa's sleigh + clean non-overlapping courtyard landing sector!
        const start = sleighCargoPosAt(launchT, -0.92, 0.44, ((cycle * 17 + fg.seedBase) % 5 - 2) * 0.08);
        const cr = prng(fg.seedBase + cycle * 97);
        const [sx, sz] = giftSectors[(idx + cycle * 2) % giftSectors.length];
        const rawLandX = sx + (cr() - 0.5) * 0.32;
        const rawLandZ = sz + (cr() - 0.5) * 0.28;
        const [landX, landZ] = pushClearOfCourtyardProps(rawLandX, rawLandZ);
        const GIFT_REST_Y = 0.012;

        // Hide impact puffs by default; animate them right after touchdown!
        for (const pf of fg.puffs) pf.visible = false;

        if (age < 0.34) {
          // Phase 1: Elastic pop-out upward from Santa's moving sleigh cargo bay!
          const u = age / 0.34;
          const sc = Math.min(1, u * u * (3 - 2 * u));
          const liveStart = sleighCargoPosAt(t, -0.92, 0.44, 0);
          const x = THREE.MathUtils.lerp(liveStart.x, THREE.MathUtils.lerp(start.x, landX, 0.12), u);
          const z = THREE.MathUtils.lerp(liveStart.z, THREE.MathUtils.lerp(start.z, landZ, 0.12), u);
          const y = THREE.MathUtils.lerp(liveStart.y, start.y + 0.34, Math.sin(u * Math.PI * 0.5));
          fg.box.visible = true;
          fg.box.position.set(x, y, z);
          fg.box.scale.setScalar(Math.max(0.001, sc));
          fg.box.rotation.set(u * fg.spinX * 0.25, fg.landYaw * u, u * fg.spinZ * 0.25);
          fg.shadow.visible = false;
        } else if (age < 1.54) {
          // Phase 2: Real parabolic gravity drop + graceful paper tumble unwinding smoothly to flat landing!
          const u = (age - 0.34) / 1.20;
          const easeHoriz = 1 - (1 - u) * (1 - u) * 0.45;
          const x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(start.x, landX, 0.12), landX, easeHoriz);
          const z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(start.z, landZ, 0.12), landZ, easeHoriz);
          const peakY = start.y + 0.34;
          const y = GIFT_REST_Y + Math.max(0, (peakY - GIFT_REST_Y) * (1 - u * u));
          const tumbleDamp = Math.sin(u * Math.PI); // returns cleanly to 0 right at touchdown!
          fg.box.visible = true;
          fg.box.position.set(x, y, z);
          fg.box.scale.setScalar(1);
          fg.box.rotation.set(tumbleDamp * fg.spinX * 0.48, fg.landYaw + (1 - u) * 1.15, tumbleDamp * fg.spinZ * 0.48);

          // Growing soft contact shadow on the snow directly underneath!
          fg.shadow.visible = true;
          fg.shadow.position.set(x, 0.004, z);
          fg.shadow.scale.setScalar(0.35 + u * 0.72);
          fg.shadowMat.opacity = 0.06 + u * 0.24;
        } else if (age < 2.14) {
          // Phase 3: Crisp 2-hop damped bounce on the snow surface + subtle squash & stretch + cut-paper star puff!
          const u = (age - 1.54) / 0.60;
          let bounceY = 0;
          let squash = 1;
          if (u < 0.62) {
            const bu = u / 0.62;
            bounceY = Math.sin(bu * Math.PI) * 0.23;
            squash = bu < 0.16 ? 1 - Math.sin((bu / 0.16) * Math.PI) * 0.14 : 1;
          } else {
            const bu = (u - 0.62) / 0.38;
            bounceY = Math.sin(bu * Math.PI) * 0.055;
            squash = bu < 0.25 ? 1 - Math.sin((bu / 0.25) * Math.PI) * 0.06 : 1;
          }
          const invSq = 1 / Math.sqrt(squash);
          fg.box.visible = true;
          fg.box.position.set(landX, GIFT_REST_Y + bounceY, landZ);
          fg.box.scale.set(invSq, squash, invSq);
          fg.box.rotation.set(0, fg.landYaw, Math.sin(u * Math.PI * 2) * (1 - u) * 0.10);

          fg.shadow.visible = true;
          fg.shadow.position.set(landX, 0.004, landZ);
          fg.shadow.scale.setScalar(1.06 - bounceY * 0.7);
          fg.shadowMat.opacity = 0.30 - bounceY * 0.35;

          // Radiating cut-paper snow/star puff around the landing base!
          if (u < 0.72) {
            const pu = u / 0.72;
            const pScale = Math.sin(pu * Math.PI) * 0.95;
            for (let k = 0; k < fg.puffs.length; k++) {
              const pf = fg.puffs[k];
              const a = (k / fg.puffs.length) * Math.PI * 2 + fg.landYaw;
              const rad = 0.14 + pu * 0.34;
              pf.visible = pScale > 0.03;
              pf.position.set(landX + Math.cos(a) * rad, 0.05 + Math.sin(pu * Math.PI) * 0.20, landZ + Math.sin(a) * rad);
              pf.rotation.set(0, a + pu * 2.2, pu * 1.4);
              pf.scale.setScalar(Math.max(0.01, pScale));
            }
          }
        } else if (age < 4.90) {
          // Phase 4: Resting cleanly on the snowy surface (above shadow disk & ground — ZERO Z-fighting!)
          fg.box.visible = true;
          fg.box.position.set(landX, GIFT_REST_Y, landZ);
          fg.box.scale.setScalar(1);
          fg.box.rotation.set(0, fg.landYaw, 0);
          fg.shadow.visible = true;
          fg.shadow.position.set(landX, 0.004, landZ);
          fg.shadow.scale.setScalar(1.05);
          fg.shadowMat.opacity = 0.28;
        } else if (age < 5.70) {
          // Phase 5: Smooth magical papercraft spin-lift-shrink vanish (ZERO abrupt pop/teleport!)
          const u = (age - 4.90) / 0.80;
          const ease = u * u * (3 - 2 * u);
          const sc = Math.max(0.001, 1 - ease);
          fg.box.visible = sc > 0.01;
          fg.box.position.set(landX, GIFT_REST_Y + ease * 0.18, landZ);
          fg.box.scale.setScalar(sc);
          fg.box.rotation.set(0, fg.landYaw + ease * 1.8, ease * 0.18);
          fg.shadow.visible = sc > 0.02;
          fg.shadow.position.set(landX, 0.004, landZ);
          fg.shadow.scale.setScalar(1.05 * sc);
          fg.shadowMat.opacity = 0.28 * (1 - ease);

          // Tiny golden shimmer puff as it folds away
          const pScale = Math.sin(u * Math.PI) * 0.72;
          for (let k = 0; k < fg.puffs.length; k++) {
            const pf = fg.puffs[k];
            const a = (k / fg.puffs.length) * Math.PI * 2 + u * 2.4;
            const rad = 0.12 + u * 0.24;
            pf.visible = pScale > 0.03;
            pf.position.set(landX + Math.cos(a) * rad, 0.10 + u * 0.32, landZ + Math.sin(a) * rad);
            pf.rotation.set(0, a, u * 1.8);
            pf.scale.setScalar(Math.max(0.01, pScale));
          }
        } else {
          // Brief clean hidden beat before smoothly re-emerging from Santa's sleigh!
          fg.box.visible = false;
          fg.shadow.visible = false;
        }
      });

      // Update the spreading cut-paper flowers & fluttering paper petals cascading below Santa's sleigh!
      for (const fl of fallingFlorals) {
        const total = t + fl.offset;
        const cycle = Math.floor(total / fl.period);
        const age = total - cycle * fl.period;
        const launchT = cycle * fl.period - fl.offset;

        const cr = prng(fl.seedBase + cycle * 131);
        const start = sleighCargoPosAt(launchT, -0.85 + (cr() - 0.5) * 1.4, 0.28 + cr() * 0.35, (cr() - 0.5) * 0.65);
        // Spread wide naturally below & slightly in front of Santa's sleigh!
        const landX = THREE.MathUtils.clamp(start.x + (cr() - 0.5) * 4.6, -3.2, 3.2);
        const landZ = THREE.MathUtils.clamp(start.z + 0.55 + (cr() - 0.32) * 3.1, -1.0, 2.75);
        const landYaw = cr() * Math.PI * 2;
        const fallDur = fl.period * 0.50;
        const restEnd = fl.period * 0.80;
        const fadeEnd = fl.period * 0.94;

        if (age < fallDur) {
          const u = age / fallDur;
          const appear = Math.min(1, age / 0.28);
          const flutter = Math.sin(u * Math.PI); // aerodynamic horizontal glide peaking mid-fall, settling at touchdown!
          const x = THREE.MathUtils.lerp(start.x, landX, u) + Math.sin(age * fl.swayFreq + fl.seedBase) * fl.swayAmp * flutter;
          const z = THREE.MathUtils.lerp(start.z, landZ, u) + Math.cos(age * fl.swayFreq * 0.82 + fl.seedBase) * fl.swayAmp * 0.72 * flutter;
          const y = Math.max(fl.restY, start.y * (1 - Math.pow(u, 1.38)) + Math.sin(age * 2.6 + fl.seedBase) * 0.08 * flutter);
          fl.mesh.visible = true;
          fl.mesh.position.set(x, y, z);
          fl.mesh.scale.setScalar(Math.max(0.001, fl.baseScale * appear));
          // Centered mesh settles strictly horizontal (-PI/2) right at touchdown — ZERO dipping below snow!
          fl.mesh.rotation.set(
            THREE.MathUtils.lerp(Math.sin(age * 2.1 + fl.seedBase) * 0.9, -Math.PI * 0.5, u * u),
            landYaw + (1 - u) * 2.4,
            Math.cos(age * 1.9 + fl.seedBase) * 0.55 * (1 - u),
          );
        } else if (age < restEnd) {
          fl.mesh.visible = true;
          fl.mesh.position.set(landX, fl.restY, landZ);
          fl.mesh.scale.setScalar(fl.baseScale);
          fl.mesh.rotation.set(-Math.PI * 0.5, landYaw, 0);
        } else if (age < fadeEnd) {
          const u = (age - restEnd) / (fadeEnd - restEnd);
          const sc = fl.baseScale * Math.max(0.001, 1 - u * u * (3 - 2 * u));
          fl.mesh.visible = sc > 0.01;
          fl.mesh.position.set(landX, fl.restY + u * 0.06, landZ);
          fl.mesh.scale.setScalar(sc);
          fl.mesh.rotation.set(-Math.PI * 0.5, landYaw + u * 1.2, 0);
        } else {
          fl.mesh.visible = false;
        }
      }
    });

    // Grand architectural village houses framing a wide open sky corridor for Santa's flying sleigh!
    const cottageL = makePaperCottage3D(pal, 3.75, 2.45, 2.35, 1.55, "alpine", spec.seed + 12);
    addPop(cottageL.group, -4.15, -1.85, 0.36, { delay: 0.12, swayAmp: 0.004 });
    updaters.push(cottageL.updateSmoke);
    addWarmLight(-3.5, 1.5, -0.7, "#ffba55", pal.night ? 1.45 : 0.65, 7.6);

    const bakeryR = makePaperCottage3D(pal, 3.65, 2.35, 2.28, 1.50, "bakery", spec.seed + 16);
    addPop(bakeryR.group, 4.20, -1.75, -0.36, { delay: 0.18, swayAmp: 0.004 });
    updaters.push(bakeryR.updateSmoke);
    addWarmLight(3.5, 1.5, -0.6, "#ffbe60", pal.night ? 1.35 : 0.65, 7.4);

    // Background decorated Christmas tree set cleanly behind the flight path + cozy courtyard campfire & Snowman!
    const heroTree = makePaperTree3D(pal, "decoratedPine", 3.95, spec.seed + 24);
    addPop(heroTree, 0.0, -3.55, 0.08, { delay: 0.10, swayAmp: 0.010 });

    const campfire = makePaperCampfire3D(pal, spec.seed + 30);
    addPop(campfire.group, 0.12, 0.55, 0.12, { delay: 0.08, scale: 0.62, swayAmp: 0.004 });
    updaters.push(campfire.update);

    addPop(makePaperStoryProp(pal, "firewood", spec.seed + 35), -0.88, 0.65, 0.35, { scale: 0.68 });
    addPop(makePaperStoryProp(pal, "sled", spec.seed + 37), 1.32, 0.72, -0.45, { scale: 0.68 });
    addPop(makePaperStoryProp(pal, "snowman", spec.seed + 39), -1.65, 0.15, 0.28, { scale: 0.56 });
    addPop(makePaperStoryProp(pal, "signpost", spec.seed + 41), 1.85, 0.05, -0.22, { scale: 0.78 });

    // Tall 2.80u Victorian streetlamps framing the cottage lane (clear of campfire & snowman!)
    placeLantern(-2.25, 0.85, 0.24);
    placeLantern(2.35, 0.80, -0.24);
    placeFence(-5.15, 0.45, 0.35);
    placeFence(5.15, 0.50, -0.35);

    const gColors = [pal.wrapColor, pal.pineMid, pal.flowerLead, "#355d96", pal.flowerGold];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 1.4 - 0.7;
      const gb = foldedGiftBox(0.25, 0.22 + (i % 2) * 0.07, 0.24, gColors[i % gColors.length], pal.ribbonColor, spec.seed + 60 + i * 5);
      addPop(gb, Math.sin(a) * 1.05, -2.05 + Math.cos(a) * 0.68, a * 0.6, { swayAmp: 0.004 });
    }

    placeSpecialPromptPieces(0.05, 1.38);
    placeDrift(-2.2, -4.1, 0.18, 1.1);
    placeDrift(2.4, -4.0, -0.20, 1.1);
    placeFlower(-1.35, 1.05, 0.95);
    placeFlower(1.45, 1.10, 0.95);
    placeFlower(0.0, -1.05, 1.0);
    populateOuterRing("winter");
  } else if (variant === "papercraftSantaFlowers") {
    // HERO: Grand 4.0-unit Conservatory & Alpine Cottage + 2.80u streetlamps + doorway-proportioned Santa (1.15u) & Reindeer (0.89u)!
    const conservatory = makePaperCottage3D(pal, 4.10, 2.55, 2.45, 1.58, "conservatory", spec.seed + 34);
    addPop(conservatory.group, 0.65, -2.25, -0.06, { delay: 0.16, swayAmp: 0.004 });
    addWarmLight(0.65, 1.9, -1.0, "#ffdf8c", pal.night ? 1.45 : 0.72, 8.6);

    const sideHouse = makePaperCottage3D(pal, 3.75, 2.40, 2.35, 1.55, "alpine", spec.seed + 40);
    addPop(sideHouse.group, -3.45, -1.35, 0.38, { delay: 0.18, swayAmp: 0.004 });
    updaters.push(sideHouse.updateSmoke);

    // Grand 2.30-unit floral archway matching cottage eaves height!
    addPop(makePaperStoryProp(pal, "arch", spec.seed + 30), 0.10, -0.78, 0.04, { delay: 0.12, scale: 0.94, swayAmp: 0.007 });

    // Adult-doorway-proportioned 3D Santa (1.15u tall = ~91% of the 1.26u front door!)
    const santa = makePaperSanta3D(pal, spec.seed + 10, { seated: false, holdingBouquet: true, scale: 0.56 });
    addPop(santa.group, -0.24, -0.05, 0.08, { delay: 0.08, swayAmp: 0.007 });
    updaters.push(santa.animate);

    // Proportional storybook 3D Reindeer (0.89u to antler tips — stands at Santa's shoulder height!)
    const deer = makePaperReindeer3D(pal, spec.seed + 25, true);
    deer.group.scale.setScalar(0.54);
    addPop(deer.group, 0.95, -0.02, -2.55, { y: 0.10, delay: 0.14, swayAmp: 0.007 });
    updaters.push((t) => deer.animateStride(t, 0.4, true));

    const campfire = makePaperCampfire3D(pal, spec.seed + 45);
    addPop(campfire.group, -1.45, 0.72, 0.25, { delay: 0.12, scale: 0.62, swayAmp: 0.004 });
    updaters.push(campfire.update);

    // Delicate knee-high garden flowerbeds & wrapped presents proportioned to adult Santa!
    const heroBloomL = makePaperFlowerCluster(pal, 0.36, spec.seed + 52, true);
    const heroBloomR = makePaperFlowerCluster(pal, 0.35, spec.seed + 56, true);
    addPop(heroBloomL, -1.18, -0.18, 0.24);
    addPop(heroBloomR, 1.56, -0.22, -0.26);

    const gColors = [pal.wrapColor, pal.pineMid, pal.flowerGold, pal.flowerLead, "#386098"];
    for (let i = 0; i < 5; i++) {
      const gb = foldedGiftBox(0.24, 0.21 + (i % 2) * 0.07, 0.23, gColors[i], pal.ribbonColor, spec.seed + 70 + i * 7);
      addPop(gb, -0.82 + i * 0.41, 0.78 + (i % 2) * 0.16, (i - 2) * 0.25, { swayAmp: 0.004 });
    }

    placeSpecialPromptPieces(0.10, 1.38);
    addPop(makePaperStoryProp(pal, "signpost", spec.seed + 82), 2.55, 0.35, -0.32, { scale: 0.78 });
    addPop(makePaperStoryProp(pal, "sled", spec.seed + 84), -2.55, 0.62, 0.42, { scale: 0.68 });
    // Tall 2.80u Victorian streetlamps framing the outer courtyard edges cleanly (zero obstruction!)
    placeLantern(-2.15, 0.15, 0.22);
    placeLantern(2.25, 0.05, -0.22);
    placeFence(-3.65, 1.25, 0.30);
    placeFence(3.65, 1.20, -0.32);

    placeBlossom(-4.75, -3.25, 1.12);
    placeBlossom(3.95, -2.75, 1.14);
    addPop(makePaperTree3D(pal, "decoratedPine", 4.35, spec.seed + 92), 3.95, -0.75, -0.2);
    populateOuterRing("winter");
  } else if (variant === "papercraftSnowVillage") {
    // HERO: Grand Architectural Folded-Paper Village (3 large 3.9–4.1u houses + 2.80u streetlamps + 1.15u Santa & 0.89u Reindeer!)
    const lodge = makePaperCottage3D(pal, 3.85, 2.48, 2.40, 1.60, "alpine", spec.seed + 10);
    addPop(lodge.group, -3.35, -1.75, 0.34, { delay: 0.10, swayAmp: 0.004 });
    updaters.push(lodge.updateSmoke);
    addWarmLight(-2.8, 1.6, -0.6, "#ffba55", pal.night ? 1.45 : 0.65, 7.6);

    const bakery = makePaperCottage3D(pal, 3.75, 2.40, 2.32, 1.54, "bakery", spec.seed + 14);
    addPop(bakery.group, 3.45, -1.55, -0.34, { delay: 0.16, swayAmp: 0.004 });
    updaters.push(bakery.updateSmoke);
    addWarmLight(2.9, 1.6, -0.5, "#ffbe60", pal.night ? 1.35 : 0.62, 7.4);

    const rearHouse = makePaperCottage3D(pal, 3.60, 2.20, 2.22, 1.45, "conservatory", spec.seed + 18);
    addPop(rearHouse.group, 0.05, -3.95, 0.04, { delay: 0.22, swayAmp: 0.004 });
    addWarmLight(0.05, 1.6, -2.4, "#ffda78", pal.night ? 1.15 : 0.55, 7.2);

    // Central village square: towering 4.75-unit tree + cozy campfire + adult-doorway Santa (1.15u) & Reindeer (0.89u)!
    addPop(makePaperTree3D(pal, "decoratedPine", 4.75, spec.seed + 24), 0.12, -1.25, 0.05, { delay: 0.12 });
    const campfire = makePaperCampfire3D(pal, spec.seed + 28);
    addPop(campfire.group, 0.16, 0.72, 0.0, { delay: 0.08, scale: 0.62, swayAmp: 0.004 });
    updaters.push(campfire.update);

    const santa = makePaperSanta3D(pal, spec.seed + 32, { seated: false, holdingBouquet: false, scale: 0.56 });
    addPop(santa.group, -0.88, 0.52, 0.34, { delay: 0.14 });
    updaters.push(santa.animate);

    const deer = makePaperReindeer3D(pal, spec.seed + 38, true);
    deer.group.scale.setScalar(0.54);
    addPop(deer.group, 1.15, 0.45, -2.45, { y: 0.10, delay: 0.16 });
    updaters.push((t) => deer.animateStride(t, 0.2, true));

    addPop(makePaperStoryProp(pal, "snowman", spec.seed + 44), -2.45, 0.72, 0.42, { scale: 0.56 });
    addPop(makePaperStoryProp(pal, "sled", spec.seed + 46), 2.25, 0.85, -0.42, { scale: 0.68 });
    addPop(makePaperStoryProp(pal, "firewood", spec.seed + 48), -1.18, 1.38, 0.22, { scale: 0.68 });
    addPop(makePaperStoryProp(pal, "signpost", spec.seed + 50), 1.65, -0.25, -0.18, { scale: 0.78 });

    placeSpecialPromptPieces(0.15, 1.55);
    // Tall 2.80u Victorian streetlamps lining the village square perimeter (never blocking Santa/Reindeer/campfire!)
    placeLantern(-2.05, -0.05, 0.22);
    placeLantern(2.15, -0.05, -0.22);

    placeFence(-4.95, 0.15, 0.45);
    placeFence(4.95, 0.25, -0.45);

    placeDrift(-2.65, 2.35, 0.30, 1.0);
    placeDrift(2.75, 2.30, -0.32, 1.0);
    placeFlower(-1.75, 1.15, 0.95);
    placeFlower(1.85, 1.25, 0.95);
    populateOuterRing("winter");
  } else if (variant === "papercraftFlowerTree") {
    // HERO: Towering 5.3-unit Folded Origami Christmas Tree flanked by GRAND 4.0-unit Houses, 2.80u streetlamps & 1.15u Santa!
    const heroTree = makePaperTree3D(pal, "decoratedPine", 5.30, spec.seed + 10);
    addPop(heroTree, 0.0, -0.75, 0.08, { delay: 0.08, swayAmp: 0.01 });
    addWarmLight(0.0, 2.75, 0.35, "#ffda78", pal.night ? 1.65 : 0.82, 9.2);

    // 10 crisp 3D box-folded presents neatly knee-high under the towering tree!
    const gColors = [pal.wrapColor, pal.flowerLead, pal.pineMid, pal.flowerGold, "#365f9c", pal.flowerAlt];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.18;
      const rad = i % 2 === 0 ? 1.14 : 1.50;
      const gw = 0.23 + (i % 3) * 0.04;
      const gh = 0.21 + ((i + 1) % 3) * 0.06;
      const gd = 0.23 + ((i + 2) % 2) * 0.04;
      const gb = foldedGiftBox(gw, gh, gd, gColors[i % gColors.length], i % 2 === 0 ? pal.ribbonColor : pal.cream, spec.seed + 30 + i * 7);
      addPop(gb, Math.cos(a) * rad, -0.75 + Math.sin(a) * rad * 0.85, a + 0.4, { swayAmp: 0.004 });
    }

    // Adult-doorway Santa (1.15u), Reindeer (0.89u) & Snowman (0.86u)
    const santa = makePaperSanta3D(pal, spec.seed + 120, { seated: false, holdingBouquet: true, scale: 0.56 });
    addPop(santa.group, -1.65, 0.65, 0.35, { delay: 0.14 });
    updaters.push(santa.animate);

    const deer = makePaperReindeer3D(pal, spec.seed + 130, true);
    deer.group.scale.setScalar(0.54);
    addPop(deer.group, 1.72, 0.58, -2.55, { y: 0.10, delay: 0.16 });
    updaters.push((t) => deer.animateStride(t, 0.5, true));

    const campfire = makePaperCampfire3D(pal, spec.seed + 140);
    addPop(campfire.group, 0.0, 1.45, 0.0, { delay: 0.12, scale: 0.62, swayAmp: 0.004 });
    updaters.push(campfire.update);

    // Grand architectural 4.0-unit Alpine Cottage & Bakery towering proudly behind the courtyard!
    addPop(makePaperStoryProp(pal, "arch", spec.seed + 150), 0.0, -3.35, 0.0, { scale: 0.96 });
    const cottageL = makePaperCottage3D(pal, 3.75, 2.40, 2.35, 1.55, "alpine", spec.seed + 160);
    addPop(cottageL.group, -3.65, -1.65, 0.38, { swayAmp: 0.004 });
    updaters.push(cottageL.updateSmoke);

    const cottageR = makePaperCottage3D(pal, 3.75, 2.40, 2.35, 1.55, "bakery", spec.seed + 168);
    addPop(cottageR.group, 3.65, -1.60, -0.38, { swayAmp: 0.004 });
    updaters.push(cottageR.updateSmoke);

    placeSpecialPromptPieces(0.0, 2.15);
    addPop(makePaperStoryProp(pal, "snowman", spec.seed + 175), -2.55, 1.10, 0.35, { scale: 0.56 });
    addPop(makePaperStoryProp(pal, "sled", spec.seed + 178), 2.55, 1.05, -0.35, { scale: 0.68 });
    // Tall 2.80u Victorian streetlamps framing the courtyard flanks cleanly!
    placeLantern(-2.35, 0.10, 0.24);
    placeLantern(2.38, 0.10, -0.24);

    placeBlossom(-4.95, -3.45, 1.12);
    placeBlossom(4.95, -3.40, 1.14);
    populateOuterRing("winter");
  } else {
    // papercraftFloralBouquet: Spring-Gardens Inspired Handcrafted Pop-Up Paper Flower Paradise!
    const conservatory = makePaperCottage3D(pal, 4.10, 2.50, 2.42, 1.58, "conservatory", spec.seed + 24);
    addPop(conservatory.group, 0.15, -2.55, 0.0, { delay: 0.16, swayAmp: 0.004 });
    addWarmLight(0.15, 1.95, -1.0, "#ffe2a2", pal.night ? 1.45 : 0.65, 8.6);

    const gardenHouse = makePaperCottage3D(pal, 3.70, 2.35, 2.30, 1.52, "alpine", spec.seed + 30);
    addPop(gardenHouse.group, -3.65, -1.35, 0.38, { swayAmp: 0.004 });
    updaters.push(gardenHouse.updateSmoke);

    const bakeryHouse = makePaperCottage3D(pal, 3.65, 2.30, 2.25, 1.48, "bakery", spec.seed + 34);
    addPop(bakeryHouse.group, 3.75, -1.30, -0.40, { swayAmp: 0.004 });
    updaters.push(bakeryHouse.updateSmoke);

    // Graceful 2.30-unit garden archway matching cottage eaves!
    addPop(makePaperStoryProp(pal, "arch", spec.seed + 10), 0.0, -0.55, 0.02, { delay: 0.10, scale: 0.94, swayAmp: 0.007 });

    if (pal.hasHeartStems) {
      addPop(makePaperHeartStems3D(pal, spec.seed + 42), 0.0, 0.45, 0.04, { delay: 0.06, scale: 0.95, swayAmp: 0.012 });
    } else if (pal.singleBloom) {
      addPop(makePaperFlowerCluster(pal, 0.42, spec.seed + 40, true), 0.0, 0.55, 0.04, { delay: 0.06 });
    } else {
      addPop(makePaperFlowerCluster(pal, 0.38, spec.seed + 40, true), 0.0, 0.55, 0.06, { delay: 0.06 });
      addPop(makePaperFlowerCluster(pal, 0.35, spec.seed + 44, true), -1.12, 0.72, 0.30, { delay: 0.10 });
      addPop(makePaperFlowerCluster(pal, 0.35, spec.seed + 48, true), 1.15, 0.70, -0.28, { delay: 0.10 });
      addPop(makePaperFlowerCluster(pal, 0.33, spec.seed + 52, false), -0.72, 1.38, 0.16, { delay: 0.14 });
      addPop(makePaperFlowerCluster(pal, 0.33, spec.seed + 56, false), 0.76, 1.35, -0.16, { delay: 0.14 });
      addPop(makePaperFlowerCluster(pal, 0.32, spec.seed + 58, false), -1.75, 0.18, 0.24, { delay: 0.16 });
      addPop(makePaperFlowerCluster(pal, 0.32, spec.seed + 60, false), 1.78, 0.16, -0.24, { delay: 0.16 });
    }
    if (pal.presentDesign) {
      addPop(makePaperHeroGiftBox3D(pal, spec.seed + 711), 0.0, 1.25, -0.22, { delay: 0.10, swayAmp: 0.005 });
    }

    const blossomSpots: [number, number, number][] = [
      [-5.15, -2.75, 1.15], [5.25, -2.70, 1.15],
      [-2.45, -3.95, 1.18], [2.55, -3.90, 1.18],
      [-4.85, 0.95, 1.04], [4.90, 0.90, 1.04],
    ];
    blossomSpots.forEach(([x, z, sc]) => placeBlossom(x, z, sc));

    // Tall 2.80u Victorian garden streetlamps framing the walkway beside the cottages!
    placeLantern(-2.15, 0.35, 0.20);
    placeLantern(2.20, 0.35, -0.20);

    placeFence(-3.25, 1.85, 0.32);
    placeFence(3.28, 1.82, -0.32);

    populateOuterRing("meadow");
  }

  // 4. Intricate Spinning 3D Kirigami Cut-Paper Snowflakes & Fluttering Paper Flower Petals!
  const atmosphere = makeKirigamiAtmosphere(pal, 105, 19.5, 10.5, spec.seed + 888);
  group.add(atmosphere.group);
  updaters.push(atmosphere.update);

  // 5. Macro Pop-Up Camera Framing (shows off the grand 4.0-unit houses, doorway-scaled characters & lush wide diorama!)
  const hasRobots = spec.creatures.some((c) => c.kind === "robot");
  const isFlying = variant === "papercraftSantaSleigh";
  const topH = isFlying ? 4.8 : variant === "papercraftFlowerTree" ? 5.5 : 4.2;

  return {
    group,
    base: 0,
    floats: false,
    pedestal: false,
    noAO: true,
    view: {
      above: isFlying ? 1.85 : variant === "papercraftFlowerTree" ? 1.65 : 1.45,
      distance: hasRobots ? 11.8 : isFlying ? 11.4 : 10.6,
      elevation: isFlying ? 1.55 : 1.85,
      radius: hasRobots ? 4.4 : 4.05,
    },
    frame: {
      top: topH + 0.45,
      minX: -4.6,
      maxX: 4.6,
      front: 3.6 + (hasRobots ? 1.1 : 0.2),
    },
    pitch: 0.40,
    blooms: [], // Pop-up pieces spring individually via paperHinge; never double-scale the entire 88x88 world page!
    spots: [],
    accent: pal.accentTone,
    top: new THREE.Vector3(0, topH, 0),
    animate(t: number) {
      for (const h of hinges) h.update(t);
      for (const fn of updaters) fn(t);
      for (const pl of pointLights) {
        pl.light.intensity = pl.base * (0.94 + 0.06 * Math.sin(t * 4.5 + pl.phase));
      }
    },
    glow: {
      strength: pal.night ? 0.40 : 0.20,
      radius: 0.40,
      threshold: pal.night ? 0.92 : 1.06,
    },
  };
}

/**
 * Standalone reusable 3D Flying Papercraft Santa & 4 Reindeer Sleigh Overlay!
 * Designed to combine seamlessly with compatible outdoor scenes (WALL-E & EVE Christmas snow scenes,
 * flower meadows, winter gardens, Christmas gifts & outdoor dioramas) while keeping a safe clearance
 * above the hero subjects and dropping gentle folded-paper gift boxes & blossoms into the snow/grass!
 */
export function buildPapercraftSantaSleighOverlay(
  spec: FlowerSpec,
  opts: { altitude: number; scale: number; seed: number },
): { group: THREE.Group; update: (t: number) => void } {
  const pal = buildPaperPalette(spec, "papercraftSantaSleigh");
  const group = new THREE.Group();
  const RIG_SCALE = opts.scale;
  const alt = opts.altitude;

  const rig = makePaperFlyingRig(pal, opts.seed + 17);
  rig.group.scale.setScalar(RIG_SCALE);
  group.add(rig.group);

  // Subtle folded-paper gifts fluttering gracefully from Santa's sleigh to the ground beside the hero!
  const GIFT_COUNT = 5;
  const PERIOD = 6.4;
  const colors = [pal.crimson, pal.pineMid, pal.flowerLead, "#355d96", pal.flowerGold];
  const ribbons = [pal.flowerGold, pal.cream, pal.ribbonColor, pal.cream, pal.crimson];
  const drops: { box: THREE.Group; offset: number; landX: number; landZ: number; spin: number }[] = [];
  const r = prng(opts.seed + 91);
  for (let i = 0; i < GIFT_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sc = RIG_SCALE * 1.15;
    const box = foldedGiftBox(0.24 * sc, 0.22 * sc, 0.24 * sc, colors[i % colors.length], ribbons[i % ribbons.length], opts.seed + 140 + i * 11);
    group.add(box);
    drops.push({
      box,
      offset: (i / GIFT_COUNT) * PERIOD,
      landX: side * (1.15 + r() * 1.15),
      landZ: -0.45 + (r() - 0.5) * 1.25,
      spin: (r() - 0.5) * 3.0,
    });
  }

  const poseAt = (t: number) => {
    const orbit = Math.sin(t * 0.44);
    const x = orbit * (0.75 + RIG_SCALE * 1.1);
    const y = alt + Math.sin(t * 1.2) * 0.09;
    const z = -1.25 + Math.cos(t * 0.44) * 0.25;
    const rotY = -0.34 + Math.cos(t * 0.44) * 0.14;
    const rotZ = Math.cos(t * 1.2) * 0.04;
    return { x, y, z, rotY, rotZ };
  };

  return {
    group,
    update(t: number) {
      const p = poseAt(t);
      rig.group.position.set(p.x, p.y, p.z);
      rig.group.rotation.set(0, p.rotY, p.rotZ);
      rig.update(t);

      for (const d of drops) {
        const localT = ((t + d.offset) % PERIOD + PERIOD) % PERIOD;
        const cycleIdx = Math.floor((t + d.offset) / PERIOD);
        const dropTime = cycleIdx * PERIOD - d.offset;
        const start = poseAt(dropTime);
        const startX = start.x - 0.45 * RIG_SCALE;
        const startY = start.y + 0.22 * RIG_SCALE;
        const startZ = start.z;

        const fallDur = 1.65;
        const restDur = 3.6;
        const fadeDur = 0.85;
        if (localT < fallDur) {
          const u = localT / fallDur;
          const ease = u * u;
          const popScale = Math.min(1, u * 4.5);
          d.box.scale.setScalar(Math.max(0.001, popScale));
          d.box.position.set(
            THREE.MathUtils.lerp(startX, d.landX, u),
            Math.max(0.01, startY * (1 - ease) + Math.sin(u * Math.PI) * 0.22),
            THREE.MathUtils.lerp(startZ, d.landZ, u),
          );
          d.box.rotation.set(u * d.spin, u * 2.1, u * d.spin * 0.5);
        } else if (localT < fallDur + restDur) {
          const rT = localT - fallDur;
          const hop = rT < 0.35 ? Math.sin((rT / 0.35) * Math.PI) * 0.12 : 0;
          d.box.scale.setScalar(1);
          d.box.position.set(d.landX, hop, d.landZ);
          d.box.rotation.set(0, d.spin * 0.6, 0);
        } else {
          const fU = Math.min(1, (localT - fallDur - restDur) / fadeDur);
          const sc = Math.max(0.001, 1 - fU * fU);
          d.box.scale.setScalar(sc);
          d.box.position.set(d.landX, 0, d.landZ);
          d.box.rotation.set(0, d.spin * 0.6 + fU * 2.2, 0);
        }
      }
    },
  };
}
