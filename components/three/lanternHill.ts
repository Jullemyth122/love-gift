// Luminous Lantern-Lit Flower Hillside (`setting === "lanternhill"`):
// Sits seamlessly inside Aphrodite's real rolling `openField` lush swaying grass hillside (open valley vista with
// ZERO photobombing center trees, ZERO stretched skybox textures), overlooking a delicate 3D twinkling panorama
// of distant valley city lights, with botanically proportioned stems, rich outward-sweeping green compound leaves,
// and BloomZone2-inspired warm lantern / crystal-dew ground radiance!
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type FlowerSpec } from "@/lib/flower-spec";
import { petalGeometry, random, softDisc } from "./flora";
import { formScale, headScale, headVariants, HERO_ROSE, LANTERN_TULIP, stemWeight } from "./heads";
import { flower, leafFor, neckOf, picker, taperedTube, type Arrangement, type Kit } from "./arrangements";
import { decorateLuminousBloom, luminousHueFor } from "./luminous";
import { dandelionLeafGeometry } from "./dandelion";

export function lanternHillside(spec: FlowerSpec, kit: Kit, dense: boolean): Arrangement {
  const group = new THREE.Group();
  const rnd = random(spec.seed + 55);
  const pick = picker(spec);
  const blooms: THREE.Object3D[] = [];
  const updaters: ((t: number) => void)[] = [];
  const first = pick(0);
  const isSparseHero = spec.count <= 3;
  const hasCrystal = spec.effects.includes("crystaldew");
  const hasBiolum = spec.effects.includes("biolum");

  // 1. Delicate fallen glowing petals resting naturally on the meadow floor (full fields only)
  if (!isSparseHero) {
    const fallenGeo = petalGeometry({ width: 0.10, length: 0.12, cup: 0.42, curl: 0.04, reflex: 0.02, roll: 0.06, seed: 5, shade: 0.85 }, 6, 8);
    const fallenMat = new THREE.MeshStandardMaterial({
      color: first.tone.body,
      roughness: 0.65,
      emissive: new THREE.Color("#ffd898"),
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
    });
    const fallenCount = dense ? 64 : 36;
    const fallen = new THREE.InstancedMesh(fallenGeo, fallenMat, fallenCount);
    const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), lp = new THREE.Vector3(), ls = new THREE.Vector3();
    for (let i = 0; i < fallenCount; i++) {
      const r = 0.5 + Math.sqrt(rnd()) * 3.8;
      const a = rnd() * Math.PI * 2;
      lp.set(Math.cos(a) * r, 0.02, Math.sin(a) * r * 0.72);
      lq.setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.22, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.22));
      ls.setScalar(0.55 + rnd() * 0.55);
      lm.compose(lp, lq, ls);
      fallen.setMatrixAt(i, lm);
    }
    fallen.instanceMatrix.needsUpdate = true;
    fallen.userData.noFrame = true;
    group.add(fallen);
  }

  // 2. Subtle warm incandescent fairy-bulb glow sprite nestled deep inside each lantern flower bowl
  const candleTex = softDisc("rgba(255,246,204,0.92)", "rgba(255,168,54,0)");
  const candleMatBase = new THREE.SpriteMaterial({
    map: candleTex,
    color: hasCrystal ? new THREE.Color("#d4e8ff") : new THREE.Color("#ffd47c"),
    transparent: true,
    opacity: hasCrystal ? 0.24 : 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  candleMatBase.userData.own = true;

  // 3. Foreground Hero 3D Luminous Blooms — naturally proportioned tall graceful stems + rich alternating foliage!
  const heroCount = isSparseHero ? spec.count : (dense ? 24 : 16);
  const heroSpots: { x: number; z: number; h: number; sc: number; tiltX: number; tiltZ: number }[] = [];
  if (isSparseHero) {
    const sparsePresets: Record<number, { x: number; z: number; h: number; sc: number; tiltX: number; tiltZ: number }[]> = {
      1: [{ x: 0.0, z: 0.12, h: 1.44, sc: 0.84, tiltX: 0.22, tiltZ: -0.04 }],
      2: [
        { x: -0.48, z: 0.12, h: 1.38, sc: 0.80, tiltX: 0.22, tiltZ: 0.07 },
        { x: 0.50, z: 0.22, h: 1.24, sc: 0.76, tiltX: 0.24, tiltZ: -0.07 },
      ],
      3: [
        { x: 0.0, z: -0.04, h: 1.46, sc: 0.82, tiltX: 0.20, tiltZ: 0.03 },
        { x: -0.70, z: 0.24, h: 1.24, sc: 0.76, tiltX: 0.24, tiltZ: 0.09 },
        { x: 0.72, z: 0.28, h: 1.18, sc: 0.74, tiltX: 0.24, tiltZ: -0.09 },
      ],
    };
    heroSpots.push(...(sparsePresets[spec.count] ?? sparsePresets[1]));
  } else {
    for (let i = 0; i < heroCount; i++) {
      const a = i * 2.39996 + (rnd() - 0.5) * 0.28;
      const r = 0.28 + Math.sqrt((i + 0.5) / heroCount) * 2.45;
      const x = Math.cos(a) * r * 1.18;
      const z = Math.sin(a) * r * 0.82;
      const h = 0.62 + rnd() * 0.44;
      const sc = 0.68 + rnd() * 0.22;
      heroSpots.push({ x, z, h, sc, tiltX: 0.08 + rnd() * 0.16, tiltZ: (rnd() - 0.5) * 0.16 });
    }
  }

  const swayStems: { holder: THREE.Group; ph: number; sp: number; wx: number; wz: number }[] = [];
  const candleSprites: { sp: THREE.Sprite; base: number; ph: number }[] = [];
  const petioleGeo = new THREE.CylinderGeometry(0.45, 0.72, 1.0, 5);
  petioleGeo.translate(0, 0.5, 0);
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < heroSpots.length; i++) {
    const spot = heroSpots[i];
    const { kind, tone, form } = pick(i);
    const holder = new THREE.Group();
    holder.position.set(spot.x, 0, spot.z);

    const sunflower = kind === "sunflower";
    const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
    const isDandelion = form === "dandelion";
    const useHero = !form && (kind === "rose" || kind === "peony" || kind === "lily");
    const variant = isDandelion
      ? 0
      : (!form && kind === "tulip")
        ? LANTERN_TULIP
        : (isSparseHero && useHero)
          ? HERO_ROSE
          : Math.min(headVariants[kind] - 1, i % headVariants[kind]);

    const head = flower(kit, kind, tone, variant, form);
    const headY = spot.h;
    const headLeanX = isSparseHero ? (i === 0 ? 0.04 : (spot.x > 0 ? 0.07 : -0.07)) : (rnd() - 0.5) * 0.05;
    const headLeanZ = isSparseHero ? 0.05 : (rnd() - 0.5) * 0.05;
    head.position.set(headLeanX, headY, headLeanZ);
    head.rotation.set(sunflower ? 0.82 : spot.tiltX, isSparseHero ? 0.25 + i * 0.9 : (rnd() - 0.5) * Math.PI * 2, spot.tiltZ, "YXZ");

    // Botanically realistic head-to-stem proportion (HERO_ROSE peony is naturally broad, so scale gently to match a graceful stem!)
    const kindNorm = !form && kind === "peony" && isSparseHero ? 0.78 : (!form && kind === "tulip" ? 0.92 : 1.0);
    const headSc = spot.sc * headScale[kind] * (form ? (formScale[form] ?? 1) : 1) * kindNorm;
    head.scale.setScalar(headSc);
    holder.add(head);
    head.updateMatrix();
    blooms.push(head);

    const bulb = new THREE.Sprite(candleMatBase);
    bulb.position.set(0, kind === "tulip" ? 0.14 : 0.10, 0);
    const bulbScale = (kind === "tulip" ? 0.24 : 0.22) * (0.88 + rnd() * 0.20);
    bulb.scale.setScalar(bulbScale);
    bulb.userData.noAO = true;
    bulb.userData.noFrame = true;
    head.add(bulb);
    candleSprites.push({ sp: bulb, base: bulbScale, ph: rnd() * Math.PI * 2 });

    const decoUpdate = decorateLuminousBloom(head, spec, tone, spec.seed + 300 + i * 17, { compact: !isSparseHero });
    if (decoUpdate) updaters.push(decoUpdate);

    // Graceful S-curved sturdy botanical cane/stem rooted deeply into the hillside meadow
    const weight = stemWeight(kind, form);
    const girth = (isSparseHero ? 0.030 : 0.022) * weight * Math.min(1.08, spot.sc + 0.15);
    const joint = neckOf(kit, head, girth, isSparseHero ? 0.16 : 0.12);
    holder.add(joint.receptacle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.10, 0),
      new THREE.Vector3(-headLeanX * 0.65, headY * 0.34, -0.02),
      new THREE.Vector3(headLeanX * 0.75, headY * 0.68, headLeanZ * 0.55),
      ...joint.points,
    ]);
    const stemMat = form === "twig" ? kit.part("bark") : kit.stem;
    const stemMesh = new THREE.Mesh(taperedTube(curve, isSparseHero ? 28 : 14, girth * 1.22, girth * 0.74, isSparseHero ? 8 : 6), stemMat);
    stemMesh.castShadow = true;
    holder.add(stemMesh);

    // Lush, properly oriented alternating outward-sweeping green botanical leaves (NEVER tiny random forward-facing blobs!)
    if (form !== "spiderlily" && form !== "twig") {
      const leafGeo = isDandelion ? kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) : leafFor(kit, kind);
      const np = new THREE.Vector3();
      const tangent = new THREE.Vector3();
      const leafDir = new THREE.Vector3();
      const leafX = new THREE.Vector3();
      const leafZ = new THREE.Vector3();
      const sunFace = new THREE.Vector3();
      const basis = new THREE.Matrix4();
      const leafSpecs = isSparseHero
        ? (strap
            ? [{ t: 0.24, side: -1, sc: 0.92 }, { t: 0.44, side: 1, sc: 0.82 }, { t: 0.62, side: -1, sc: 0.68 }]
            : [{ t: 0.26, side: -1, sc: 0.72 }, { t: 0.44, side: 1, sc: 0.66 }, { t: 0.62, side: -1, sc: 0.56 }, { t: 0.76, side: 1, sc: 0.44 }])
        : [{ t: 0.30, side: i % 2 ? 1 : -1, sc: 0.54 }, { t: 0.54, side: i % 2 ? -1 : 1, sc: 0.46 }];

      for (const ls of leafSpecs) {
        curve.getPointAt(ls.t, np);
        curve.getTangentAt(ls.t, tangent).normalize();
        const localR = THREE.MathUtils.lerp(girth * 1.18, girth * 0.76, ls.t);
        const zTilt = (ls.side > 0 ? 0.24 : -0.18) + (isSparseHero ? 0.14 : 0.08);
        leafDir.set(ls.side * (strap ? 0.56 : 0.84), strap ? 0.78 : 0.46, zTilt).normalize();

        // Slender petiole connecting the stem node cleanly to the compound leaf base
        const petLen = strap ? localR * 0.75 : localR * 1.15 + 0.048;
        if (!strap && !isDandelion) {
          const pet = new THREE.Mesh(petioleGeo, stemMat);
          pet.position.copy(np).addScaledVector(leafDir, localR * 0.45);
          pet.quaternion.setFromUnitVectors(upVec, leafDir);
          pet.scale.set(localR * 0.36, petLen - localR * 0.35 + 0.014, localR * 0.36);
          pet.castShadow = true;
          holder.add(pet);
        }

        const lMesh = new THREE.Mesh(leafGeo, kit.green);
        lMesh.position.copy(np).addScaledVector(leafDir, petLen);
        sunFace.set(ls.side * 0.16, 0.44, 0.88).normalize();
        leafZ.copy(sunFace).addScaledVector(leafDir, -sunFace.dot(leafDir)).normalize();
        leafX.crossVectors(leafDir, leafZ).normalize();
        basis.makeBasis(leafX, leafDir, leafZ);
        lMesh.quaternion.setFromRotationMatrix(basis);
        lMesh.scale.setScalar(ls.sc * Math.min(1.05, weight));
        lMesh.castShadow = true;
        holder.add(lMesh);
      }
    }

    group.add(holder);
    swayStems.push({ holder, ph: rnd() * Math.PI * 2, sp: 0.92 + rnd() * 0.46, wx: spot.x, wz: spot.z });
  }

  // 4. Sweeping Meadow Field of 220+ Instanced Glowing Lantern Blooms blending naturally into our real openField grass!
  if (!isSparseHero) {
    const fieldCount = dense ? 240 : 140;
    const instVariant = !first.form && first.kind === "tulip" ? LANTERN_TULIP : 0;
    const headParts = kit.head(first.kind, instVariant, first.form);
    const petalParts = headParts.filter((p) => p.part === "petal").map((p) => (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone()));
    const instHeadGeo = petalParts.length > 1 ? mergeGeometries(petalParts)! : (petalParts[0] ?? new THREE.SphereGeometry(0.18, 10, 8));
    if (petalParts.length > 1) petalParts.forEach((g) => g.dispose());
    const instHeadMat = kit.petal(first.tone);
    const instHeads = new THREE.InstancedMesh(instHeadGeo, instHeadMat, fieldCount);
    instHeads.userData.noFrame = true;

    const stemCylGeo = new THREE.CylinderGeometry(0.012, 0.017, 1.0, 5);
    stemCylGeo.translate(0, 0.5, 0);
    const instStems = new THREE.InstancedMesh(stemCylGeo, kit.stem, fieldCount);
    instStems.userData.noFrame = true;

    const bulbGeo = new THREE.SphereGeometry(0.062, 8, 6);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#ffd06e"),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const instBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, fieldCount);
    instBulbs.userData.noAO = true;
    instBulbs.userData.noFrame = true;

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    const baseHeadScale = headScale[first.kind] * (first.form ? (formScale[first.form] ?? 1) : 1) * (first.kind === "tulip" && !first.form ? 0.78 : 0.80);

    for (let i = 0; i < fieldCount; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 2.1 + Math.pow(rnd(), 0.72) * 7.8;
      const x = Math.cos(a) * r * 1.15;
      const z = Math.sin(a) * r * 0.82 - 1.4;
      const stemH = 0.42 + rnd() * 0.44;
      const tiltX = (rnd() - 0.5) * 0.22 + 0.06;
      const tiltZ = (rnd() - 0.5) * 0.22;
      const yaw = rnd() * Math.PI * 2;
      const fSc = (0.64 + rnd() * 0.34) * baseHeadScale;

      q.setFromEuler(new THREE.Euler(tiltX * 0.32, yaw, tiltZ * 0.32));
      pos.set(x, -0.04, z);
      sc.set(1, stemH + 0.06, 1);
      m.compose(pos, q, sc);
      instStems.setMatrixAt(i, m);

      const hx = x + Math.sin(tiltZ) * stemH * 0.16;
      const hy = stemH;
      const hz = z + Math.sin(tiltX) * stemH * 0.16;
      q.setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ));
      pos.set(hx, hy, hz);
      sc.setScalar(fSc);
      m.compose(pos, q, sc);
      instHeads.setMatrixAt(i, m);

      pos.set(hx, hy + 0.14 * fSc, hz);
      sc.setScalar((0.72 + rnd() * 0.42) * fSc);
      m.compose(pos, q, sc);
      instBulbs.setMatrixAt(i, m);
    }
    instStems.instanceMatrix.needsUpdate = true;
    instHeads.instanceMatrix.needsUpdate = true;
    instBulbs.instanceMatrix.needsUpdate = true;
    group.add(instStems, instHeads, instBulbs);
  }

  // 5. Distant Valley City Lights Overlooking the Twilight Hillside (3D twinkling bokeh panorama — zero fake skybox!)
  const cityCount = dense ? 360 : 200;
  const cityPos = new Float32Array(cityCount * 3);
  const cityCol = new Float32Array(cityCount * 3);
  const cityPalette = [
    new THREE.Color("#ffb44c"), // warm sodium streetlight amber
    new THREE.Color("#ffe29a"), // soft golden window light
    new THREE.Color("#fff3dc"), // ivory twilight glow
    new THREE.Color("#9ecbff"), // cool distant skyscraper accent
    new THREE.Color("#ff9078"), // warm sunset avenue taillight
  ];
  const cTmp = new THREE.Color();
  for (let i = 0; i < cityCount; i++) {
    // Cluster city lights along organic valley neighborhoods & sweeping hillside avenues in the far distance
    const cluster = (i % 7) - 3;
    const baseAngle = cluster * 0.24 + (rnd() - 0.5) * 0.34;
    const dist = 25.0 + rnd() * 14.0;
    const x = Math.sin(baseAngle) * dist;
    const z = -Math.cos(baseAngle) * dist;
    const y = 0.08 + Math.pow(rnd(), 2.2) * 1.15;
    cityPos[i * 3 + 0] = x;
    cityPos[i * 3 + 1] = y;
    cityPos[i * 3 + 2] = z;
    const pickCol = cityPalette[Math.floor(rnd() * cityPalette.length)];
    const b = (0.55 + Math.pow(rnd(), 1.6) * 0.95) * (spec.sky === "day" ? 0.35 : 1.0);
    cTmp.copy(pickCol).multiplyScalar(b);
    cityCol[i * 3 + 0] = cTmp.r;
    cityCol[i * 3 + 1] = cTmp.g;
    cityCol[i * 3 + 2] = cTmp.b;
  }
  const cityGeo = new THREE.BufferGeometry();
  cityGeo.setAttribute("position", new THREE.BufferAttribute(cityPos, 3));
  cityGeo.setAttribute("color", new THREE.BufferAttribute(cityCol, 3));
  const cityTex = softDisc("rgba(255,255,255,1)", "rgba(255,220,165,0)");
  const cityMat = new THREE.PointsMaterial({
    map: cityTex,
    size: 0.42,
    vertexColors: true,
    transparent: true,
    opacity: spec.sky === "day" ? 0.22 : 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  cityMat.userData.own = true;
  const cityLights = new THREE.Points(cityGeo, cityMat);
  cityLights.frustumCulled = false;
  cityLights.userData.noAO = true;
  cityLights.userData.noFrame = true;
  group.add(cityLights);

  // 6. Delicate Warm Golden Fireflies Drifting Over the Hillside Grass
  const flyCount = dense ? 36 : 20;
  const flyPos = new Float32Array(flyCount * 3);
  const flySeeds = Array.from({ length: flyCount }, () => [
    (rnd() - 0.5) * 9.5,
    0.35 + rnd() * 1.55,
    1.6 - rnd() * 8.5,
    rnd() * Math.PI * 2,
    0.38 + rnd() * 0.58,
  ]);
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
  const flyTex = softDisc("rgba(255,244,185,0.98)", "rgba(255,180,68,0)");
  const flyMat = new THREE.PointsMaterial({
    map: flyTex,
    size: 0.085,
    color: new THREE.Color("#ffd878").multiplyScalar(1.3),
    transparent: true,
    opacity: 0.80,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  flyMat.userData.own = true;
  const fireflies = new THREE.Points(flyGeo, flyMat);
  fireflies.frustumCulled = false;
  fireflies.userData.noAO = true;
  fireflies.userData.noFrame = true;
  group.add(fireflies);

  // 7. Radiating 3D Flower Lights + Subtle Ground Bounce illuminating surrounding swaying grass & petals
  const mainGlowColor = hasCrystal
    ? new THREE.Color("#a8d0ff")
    : hasBiolum
      ? luminousHueFor(first.tone, "#7c5cff")
      : new THREE.Color("#ffb556");
  const glowLight1 = new THREE.PointLight(mainGlowColor, isSparseHero ? 2.4 : 2.5, 8.0, 1.5);
  glowLight1.position.set(0.0, 1.25, 0.35);
  const glowLight2 = new THREE.PointLight(hasCrystal ? "#e8e4ff" : "#ffc66d", isSparseHero ? 1.4 : 2.1, 8.5, 1.5);
  glowLight2.position.set(isSparseHero ? 0.35 : 1.8, 0.95, isSparseHero ? -0.25 : -0.9);
  group.add(glowLight1, glowLight2);

  const camDist = isSparseHero ? 4.85 : 5.45;

  return {
    group,
    base: 0,
    floats: false,
    pedestal: false,
    view: {
      above: isSparseHero ? 1.15 : 1.08,
      distance: camDist,
      elevation: isSparseHero ? 0.52 : 0.72,
      radius: isSparseHero ? 1.15 : 2.25,
    },
    frame: {
      top: 2.25,
      minX: isSparseHero ? -1.15 : -2.25,
      maxX: isSparseHero ? 1.15 : 2.25,
      front: 1.85,
    },
    cameraLimits: {
      minZoom: 0.65,
      maxZoom: 1.38,
      maxTurn: THREE.MathUtils.degToRad(36),
      minTilt: THREE.MathUtils.degToRad(-6),
      maxTilt: THREE.MathUtils.degToRad(26),
      panScale: 0.45,
    },
    pitch: isSparseHero ? 0.04 : 0.10,
    blooms,
    accent: first.tone,
    spots: [],
    top: new THREE.Vector3(0, 1.65, 0),
    animate(t: number) {
      kit.wind.value = t;
      const px = kit.pointer.value.x * 3.4;
      const pz = -kit.pointer.value.y * 2.2 + 0.6;
      const pAmt = kit.pointerActive.value;
      for (const s of swayStems) {
        const dx = s.wx - px;
        const dz = s.wz - pz;
        const d2 = dx * dx + dz * dz;
        const ripple = Math.exp(-d2 * 0.42) * pAmt;
        const len = Math.sqrt(d2) + 0.01;
        s.holder.rotation.z = Math.sin(t * s.sp + s.ph) * 0.022 - (dx / len) * ripple * 0.14;
        s.holder.rotation.x = Math.cos(t * s.sp * 0.72 + s.ph) * 0.016 + (dz / len) * ripple * 0.12;
      }
      for (const c of candleSprites) {
        c.sp.scale.setScalar(c.base * (0.93 + 0.07 * Math.sin(t * 2.3 + c.ph)));
      }
      for (let i = 0; i < flyCount; i++) {
        const [x0, yOff, z0, ph, sp] = flySeeds[i];
        flyPos[i * 3] = x0 + Math.sin(t * sp * 0.7 + ph) * 0.42;
        flyPos[i * 3 + 1] = yOff + Math.sin(t * sp * 1.1 + ph * 1.3) * 0.24;
        flyPos[i * 3 + 2] = z0 + Math.cos(t * sp * 0.55 + ph) * 0.36;
      }
      flyGeo.attributes.position.needsUpdate = true;
      cityMat.opacity = (spec.sky === "day" ? 0.22 : 0.84) + 0.06 * Math.sin(t * 1.6);
      glowLight1.intensity = (isSparseHero ? 2.35 : 2.45) + 0.18 * Math.sin(t * 2.2);
      glowLight2.intensity = (isSparseHero ? 1.35 : 2.05) + 0.14 * Math.cos(t * 1.8 + 1.1);
      for (const fn of updaters) fn(t);
    },
    glow: {
      strength: 0.46,
      radius: 0.52,
      threshold: 0.84,
    },
  };
}
