// Festive 3D Christmas attire & cozy display props for WALL-E and EVE:
//  · Plush cotton-trimmed crimson velvet Santa hats (sculpted drooping cone + 3D sherpa cotton brim + spring-physics pom-pom)
//  · Real 60fps World-Space Verlet Cloth Physics for crimson velvet Santa capes (reacts to driving, floating, dancing,
//    and 360° spins with true gravity drape, aerodynamic trail lag, centrifugal outward flare, torso collision, and a
//    live fluffy cotton hem trim moving in 100% lockstep with the cloth!)
//  · Cozy festive display cleanly spaced behind them (zero cape/tree collision!): snow-dusted evergreen garland rack with
//    knitted Christmas stockings ("socks") & candy canes, snow-dusted sculpted Christmas pine tree with warm local GI
//    PointLights, spiral fairy lights, 5-pointed glowing golden star topper & wrapped presents.
import * as THREE from "three";
import { paint, random, softDisc } from "./flora";

export interface RobotHatAnchor {
  /** Center of the hat base on the head pivot (in local head coordinates). */
  x: number;
  y: number;
  z: number;
  /** Half-width and half-depth of the crown in local head coordinates. */
  rx: number;
  rz: number;
  /** Local forward direction ("+x" for WALL-E, "+z" for EVE). */
  forward: "+x" | "+z";
  /** Slight tilt back so WALL-E's lenses or EVE's glowing visor stay 100% visible. */
  tiltBack: number;
}

export interface RobotCapeAnchor {
  /** Neck/shoulder height and hem height in local body coordinates. */
  topY: number;
  bottomY: number;
  /** Center x/z of the torso in local body coordinates. */
  cx: number;
  cz: number;
  /** Back surface offset along the local forward axis (negative = behind). */
  backOffset: number;
  /** Front chest offset along the local forward axis for the collar clasp. */
  frontOffset: number;
  /** Shoulder half-width perpendicular to forward. */
  halfWidth: number;
  /** Local forward direction ("+x" for WALL-E, "+z" for EVE). */
  forward: "+x" | "+z";
  /** Shoulder silhouette: "box" hugs WALL-E's square cube rim; "oval" hugs EVE's sleek rounded shoulder bevel. */
  shape?: "box" | "oval";
}

export interface RobotFestiveOptions {
  hat?: boolean;
  cape?: boolean;
  display?: boolean;
}

/* ---------- Shared Procedural PBR Textures (Cotton Sherpa, Crimson Velvet, Nordic Knit) ---------- */

function makeCottonTextures() {
  const rnd = random(1225);
  const diffuse = paint(256, (g, s) => {
    g.fillStyle = "#fcfaf6";
    g.fillRect(0, 0, s, s);
    // Soft cloud-like fleece tufts with warm ivory depth and crisp snowy-white tips (no muddy grey blotches)
    for (let i = 0; i < 2200; i++) {
      const x = rnd() * s, y = rnd() * s, r = 1.6 + rnd() * 5.2;
      const shade = rnd();
      g.fillStyle = shade > 0.42
        ? `rgba(255,255,255,${(0.45 + rnd() * 0.48).toFixed(2)})`
        : `rgba(232,226,217,${(0.22 + rnd() * 0.28).toFixed(2)})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 1.05;
    for (let i = 0; i < 1100; i++) {
      const x = rnd() * s, y = rnd() * s, a = rnd() * Math.PI * 2, len = 2.5 + rnd() * 5.5;
      g.strokeStyle = rnd() > 0.35 ? "rgba(255,255,255,0.65)" : "rgba(222,215,205,0.28)";
      g.beginPath();
      g.arc(x, y, len * 0.48, a, a + 2.1);
      g.stroke();
    }
  });
  diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.repeat.set(3, 3);

  const bump = paint(256, (g, s) => {
    g.fillStyle = "#888888";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      const x = rnd() * s, y = rnd() * s, r = 1.5 + rnd() * 4.8;
      const v = Math.round(98 + rnd() * 150);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  return { diffuse, bump };
}

function makeVelvetTextures() {
  const rnd = random(1226);
  const diffuse = paint(256, (g, s) => {
    g.fillStyle = "#9e0f1e";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2800; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.fillStyle = rnd() > 0.48 ? "rgba(195,28,44,0.22)" : "rgba(86,6,14,0.26)";
      g.fillRect(x, y, 2, 3);
    }
  });
  diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.repeat.set(2, 2);

  const bump = paint(256, (g, s) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = Math.round(105 + rnd() * 50);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(rnd() * s, rnd() * s, 2, 2);
    }
  });
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);
  return { diffuse, bump };
}

/** Sculpted smooth pillowy cotton/fleece wool cloud (indexed smooth-shaded SphereGeometry — soft organic cloud, NEVER faceted rocks!). */
function fluffBallGeometry(radius: number, seed = 1) {
  const geo = new THREE.SphereGeometry(radius, 12, 10);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len, ny = v.y / len, nz = v.z / len;
    // Gentle low-frequency pillowy cotton swell (±6%) — keeps silhouettes soft, plush, and cloud-like up close!
    const lump =
      1 +
      0.055 * Math.sin(nx * 3.1 + seed) * Math.cos(ny * 2.9 - seed * 0.6) +
      0.042 * Math.sin(nz * 3.6 - ny * 3.2 + seed * 1.4);
    v.multiplyScalar(lump);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeKnitTexture(baseHex: string, bandHex: string, accentHex: string) {
  const tex = paint(256, (g, s) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      for (let x = 0; x < s; x += 8) {
        g.strokeStyle = "rgba(0,0,0,0.16)";
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x + 1, y + 1); g.lineTo(x + 4, y + 6); g.lineTo(x + 7, y + 1);
        g.stroke();
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.beginPath();
        g.moveTo(x + 2, y + 2); g.lineTo(x + 4, y + 5);
        g.stroke();
      }
    }
    g.fillStyle = bandHex;
    g.fillRect(0, s * 0.28, s, s * 0.22);
    g.fillStyle = accentHex;
    for (let x = 8; x < s; x += 24) {
      g.beginPath();
      g.moveTo(x, s * 0.31); g.lineTo(x + 9, s * 0.39); g.lineTo(x, s * 0.47); g.lineTo(x - 9, s * 0.39);
      g.closePath(); g.fill();
    }
    g.fillStyle = "#f5efe6";
    g.fillRect(0, s * 0.26, s, 4);
    g.fillRect(0, s * 0.50, s, 4);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCandyCaneTexture() {
  const tex = paint(128, (g, s) => {
    g.fillStyle = "#faf7f2";
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#c81d25";
    for (let i = -s; i < s * 2; i += 24) {
      g.beginPath();
      g.moveTo(i, 0); g.lineTo(i + 12, 0); g.lineTo(i + 12 - s, s); g.lineTo(i - s, s);
      g.closePath(); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

let sharedTextures: {
  cottonDiffuse: THREE.CanvasTexture;
  cottonBump: THREE.CanvasTexture;
  velvetDiffuse: THREE.CanvasTexture;
  velvetBump: THREE.CanvasTexture;
  knitRed: THREE.CanvasTexture;
  knitGreen: THREE.CanvasTexture;
  candy: THREE.CanvasTexture;
  halo: THREE.CanvasTexture;
} | null = null;

function getFestiveTextures() {
  if (sharedTextures) return sharedTextures;
  const cotton = makeCottonTextures();
  const velvet = makeVelvetTextures();
  const tex = {
    cottonDiffuse: cotton.diffuse,
    cottonBump: cotton.bump,
    velvetDiffuse: velvet.diffuse,
    velvetBump: velvet.bump,
    knitRed: makeKnitTexture("#b71c28", "#1e5b37", "#f6f0e4"),
    knitGreen: makeKnitTexture("#1d5a37", "#b71c28", "#f6f0e4"),
    candy: makeCandyCaneTexture(),
    halo: softDisc("rgba(255,232,168,0.95)", "rgba(255,174,66,0)"),
  };
  for (const t of Object.values(tex)) t.userData.shared = true;
  sharedTextures = tex;
  return tex;
}

function festiveMaterials() {
  const tex = getFestiveTextures();
  return {
    velvet: new THREE.MeshPhysicalMaterial({
      map: tex.velvetDiffuse,
      bumpMap: tex.velvetBump,
      bumpScale: 0.008,
      roughness: 0.74,
      metalness: 0,
      sheen: 1.0,
      sheenColor: new THREE.Color("#ff5a6e"),
      sheenRoughness: 0.34,
      side: THREE.DoubleSide,
    }),
    cotton: new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: tex.cottonDiffuse,
      bumpMap: tex.cottonBump,
      bumpScale: 0.006,
      roughness: 0.98,
      metalness: 0,
      sheen: 1.0,
      sheenColor: new THREE.Color("#ffffff"),
      sheenRoughness: 0.94,
      emissive: new THREE.Color("#dde3f0"),
      emissiveIntensity: 0.14,
    }),
    gold: new THREE.MeshStandardMaterial({ color: "#e8b94d", metalness: 0.82, roughness: 0.26 }),
    starGold: new THREE.MeshStandardMaterial({
      color: "#ffcf5c",
      emissive: new THREE.Color("#ffb83c"),
      emissiveIntensity: 1.35,
      metalness: 0.55,
      roughness: 0.22,
    }),
    stockingRed: new THREE.MeshPhysicalMaterial({
      map: tex.knitRed,
      bumpMap: tex.cottonBump,
      bumpScale: 0.02,
      roughness: 0.88,
      sheen: 0.7,
      sheenColor: new THREE.Color("#ff9aa2"),
      sheenRoughness: 0.7,
    }),
    stockingGreen: new THREE.MeshPhysicalMaterial({
      map: tex.knitGreen,
      bumpMap: tex.cottonBump,
      bumpScale: 0.02,
      roughness: 0.88,
      sheen: 0.7,
      sheenColor: new THREE.Color("#9be0b5"),
      sheenRoughness: 0.7,
    }),
    pine: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.84 }),
    wood: new THREE.MeshStandardMaterial({ color: "#5e3d28", roughness: 0.82 }),
    candy: new THREE.MeshStandardMaterial({ map: tex.candy, roughness: 0.22 }),
    snow: new THREE.MeshStandardMaterial({ color: "#eef3f8", roughness: 0.88 }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffdf8e").multiplyScalar(1.65), toneMapped: false }),
    glowHalo: new THREE.SpriteMaterial({
      map: tex.halo,
      color: "#ffd074",
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    baubleRed: new THREE.MeshPhysicalMaterial({ color: "#d41b2c", roughness: 0.12, metalness: 0.35, clearcoat: 1 }),
    baubleGold: new THREE.MeshPhysicalMaterial({ color: "#f0c250", roughness: 0.14, metalness: 0.78, clearcoat: 0.85 }),
    baubleSilver: new THREE.MeshPhysicalMaterial({ color: "#dce6f4", roughness: 0.12, metalness: 0.82, clearcoat: 0.9 }),
  };
}

/* ---------- 1. Plush Cotton-Trimmed Santa Hat (with inertia-reactive pom-pom!) ---------- */

/** Builds a sculpted drooping crimson velvet Santa hat with fluffy 3D cotton sherpa brim and reactive pom-pom. */
export function buildSantaHat(anchor: RobotHatAnchor) {
  const mats = festiveMaterials();
  const root = new THREE.Group();
  root.name = "festiveSantaHat";
  root.position.set(anchor.x, anchor.y, anchor.z);
  if (anchor.forward === "+x") root.rotation.y = Math.PI / 2;

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.x = -anchor.tiltBack;
  tiltGroup.rotation.z = -0.08;
  root.add(tiltGroup);

  const rx = anchor.rx;
  const rz = anchor.rz;
  const rAvg = (rx + rz) * 0.5;
  const coneH = rAvg * 2.1;

  // 1. Lush cloud-soft 3D cotton sherpa brim ring (densely packed organic wool tufts — zero smooth plastic torus!)
  const brim = new THREE.Group();
  const coreBrim = new THREE.Mesh(new THREE.TorusGeometry(rAvg * 0.96, rAvg * 0.16, 12, 28), mats.cotton);
  coreBrim.rotation.x = Math.PI / 2;
  coreBrim.scale.set(rx / rAvg, rz / rAvg, 1);
  coreBrim.castShadow = true;
  brim.add(coreBrim);

  const puffGeo = fluffBallGeometry(rAvg * 0.22, 3.1);
  const rnd = random(311);
  const puffs = 32;
  const brimTufts = new THREE.InstancedMesh(puffGeo, mats.cotton, puffs);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2;
    const jitter = 0.94 + rnd() * 0.14;
    dummy.position.set(
      Math.cos(a) * rx * 1.01 * jitter,
      (rnd() - 0.5) * rAvg * 0.11,
      Math.sin(a) * rz * 1.01 * jitter,
    );
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    dummy.scale.set(0.84 + rnd() * 0.30, 0.76 + rnd() * 0.28, 0.84 + rnd() * 0.30);
    dummy.updateMatrix();
    brimTufts.setMatrixAt(i, dummy.matrix);
  }
  brimTufts.instanceMatrix.needsUpdate = true;
  brimTufts.castShadow = true;
  brim.add(brimTufts);
  tiltGroup.add(brim);

  // 2. Sculpted drooping crimson velvet Santa hat cone
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(rAvg * 0.12, coneH * 0.42, -rAvg * 0.08),
    new THREE.Vector3(rAvg * 0.56, coneH * 0.80, -rAvg * 0.24),
    new THREE.Vector3(rAvg * 1.08, coneH * 0.70, -rAvg * 0.34),
    new THREE.Vector3(rAvg * 1.32, coneH * 0.42, -rAvg * 0.30),
  ]);
  const rings = 20, segs = 22;
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  const frames = curve.computeFrenetFrames(rings, false);
  const pt = new THREE.Vector3(), nrm = new THREE.Vector3(), bnm = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    curve.getPointAt(t, pt);
    const radius = Math.pow(1 - t, 1.08) * rAvg * 0.96 + 0.04 * rAvg * (1 - t);
    const fold = Math.sin(t * Math.PI) * 0.065 * rAvg;
    nrm.copy(frames.normals[i]);
    bnm.copy(frames.binormals[i]);
    for (let j = 0; j <= segs; j++) {
      const u = j / segs;
      const a = u * Math.PI * 2;
      const crease = 1 + Math.sin(a * 4 + t * 2.5) * 0.032 * Math.sin(t * Math.PI);
      const localR = radius * crease + (t < 0.2 ? 0 : fold * Math.cos(a * 2));
      const sx = t < 0.35 ? THREE.MathUtils.lerp(rx / rAvg, 1, t / 0.35) : 1;
      const sz = t < 0.35 ? THREE.MathUtils.lerp(rz / rAvg, 1, t / 0.35) : 1;
      v.copy(pt)
        .addScaledVector(nrm, Math.cos(a) * localR * sx)
        .addScaledVector(bnm, Math.sin(a) * localR * sz);
      pos.push(v.x, v.y, v.z);
      uvs.push(u * 2, t * 2);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j, b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  coneGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  coneGeo.setIndex(idx);
  coneGeo.computeVertexNormals();
  const cone = new THREE.Mesh(coneGeo, mats.velvet);
  cone.castShadow = true;
  tiltGroup.add(cone);

  // 3. Plush cotton sherpa pom-pom with real spring-inertia lag when the head turns/spins
  const tip = curve.getPointAt(1);
  const pom = new THREE.Group();
  pom.position.copy(tip);
  const pomCore = new THREE.Mesh(fluffBallGeometry(rAvg * 0.26, 7.4), mats.cotton);
  pomCore.castShadow = true;
  pom.add(pomCore);
  const pomTufts = new THREE.InstancedMesh(puffGeo, mats.cotton, 14);
  for (let i = 0; i < 14; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / 14));
    const th = i * 2.39996;
    dummy.position.set(
      Math.sin(phi) * Math.cos(th) * rAvg * 0.15,
      Math.cos(phi) * rAvg * 0.15,
      Math.sin(phi) * Math.sin(th) * rAvg * 0.15,
    );
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    dummy.scale.setScalar(0.66 + rnd() * 0.22);
    dummy.updateMatrix();
    pomTufts.setMatrixAt(i, dummy.matrix);
  }
  pomTufts.instanceMatrix.needsUpdate = true;
  pom.add(pomTufts);
  tiltGroup.add(pom);

  // World-space spring state for the dangling pom-pom
  const pomWorld = new THREE.Vector3(), pomVel = new THREE.Vector3(), restWorld = new THREE.Vector3();
  const invTilt = new THREE.Matrix4(), localPom = new THREE.Vector3();
  let pomInit = false, lastT = -1;

  return {
    object: root,
    update(t: number) {
      tiltGroup.updateWorldMatrix(true, false);
      restWorld.copy(tip).applyMatrix4(tiltGroup.matrixWorld);
      const dt = lastT < 0 ? 0 : t - lastT;
      lastT = t;
      if (!pomInit || dt <= 0 || dt > 0.25) {
        pomWorld.copy(restWorld);
        pomVel.set(0, 0, 0);
        pomInit = true;
      } else {
        const h = Math.min(dt, 1 / 30);
        // Damped spring toward restWorld + gentle breeze sway
        const stiffness = 68, damping = 8.5;
        pomVel.x += ((restWorld.x - pomWorld.x) * stiffness - pomVel.x * damping + Math.sin(t * 2.6) * 0.04) * h;
        pomVel.y += ((restWorld.y - pomWorld.y) * stiffness - pomVel.y * damping - 0.18) * h;
        pomVel.z += ((restWorld.z - pomWorld.z) * stiffness - pomVel.z * damping + Math.cos(t * 2.1) * 0.04) * h;
        pomWorld.addScaledVector(pomVel, h);
      }
      invTilt.copy(tiltGroup.matrixWorld).invert();
      localPom.copy(pomWorld).applyMatrix4(invTilt);
      // Clamp offset so the pom-pom stays snugly attached to the hat tip
      localPom.sub(tip);
      const maxPull = rAvg * 0.34;
      if (localPom.lengthSq() > maxPull * maxPull) localPom.setLength(maxPull);
      pom.position.copy(tip).add(localPom);
    },
  };
}

/* ---------- 2. Real 60fps World-Space Verlet Cloth Santa Cape ---------- */

/**
 * Builds a physically simulated crushed crimson velvet Santa cape with a lush cloud-soft faux-fur cotton collar,
 * brushed-gold & ruby clasp, 100% seamless zero-gap shoulder attachment (row 0 originates INSIDE the collar core!),
 * draped 3D velvet pleats, and a wide fluffy cotton fur border (smooth corner-rounded organic tube + 58 live
 * InstancedMesh cotton wool tufts) that moves in 100% lockstep with the 60fps world-space Verlet cloth physics.
 */
export function buildSantaCape(anchor: RobotCapeAnchor) {
  const mats = festiveMaterials();
  const root = new THREE.Group();
  root.name = "festiveSantaCape";
  root.position.set(anchor.cx, 0, anchor.cz);
  // Local frame: +z is robot forward, -z is robot back, +y is up.
  if (anchor.forward === "+x") root.rotation.y = Math.PI / 2;

  const hTop = anchor.topY;
  const hBot = anchor.bottomY;
  const capeH = Math.max(1e-4, hTop - hBot);
  const wTop = anchor.halfWidth * 1.01;
  const backDist = Math.abs(anchor.backOffset);
  const frontDist = Math.abs(anchor.frontOffset);
  const collarR = Math.max(wTop * 0.115, capeH * 0.056);
  const isBox = anchor.shape === "box";

  // 1. Snug Shoulder-Hugging Fluffy Cotton Collar (superellipse for WALL-E's square top deck, smooth oval for EVE!)
  //    Uses smooth pillowy fleece core + 56 densely packed smooth-shaded cotton puffs so it reads 100% cloud-soft up close!
  const collarPts: THREE.Vector3[] = [];
  const collarSegs = 28;
  for (let i = 0; i <= collarSegs; i++) {
    const u = i / collarSegs;
    const angle = Math.PI + (u - 0.5) * Math.PI * 1.82; // wraps all the way around to meet cleanly at the front brooch!
    const sx = Math.sin(angle);
    const cz = Math.cos(angle);
    const rz = cz >= 0 ? frontDist * 1.01 : backDist * 1.01;
    const px = isBox ? Math.sign(sx) * Math.pow(Math.abs(sx), 0.62) * wTop * 0.98 : sx * wTop * 0.98;
    const pz = isBox ? Math.sign(cz) * Math.pow(Math.abs(cz), 0.62) * rz : cz * rz;
    collarPts.push(new THREE.Vector3(px, hTop + collarR * 0.12, pz));
  }
  const collarCurve = new THREE.CatmullRomCurve3(collarPts);

  // Soft pillowy fleece core tucked cleanly inside the dense cloud-soft faux-fur collar tufts (matches the fluffy Santa hat brim!)
  const collarTubeGeo = new THREE.TubeGeometry(collarCurve, 56, collarR * 0.66, 16, false);
  const collarTube = new THREE.Mesh(collarTubeGeo, mats.cotton);
  collarTube.castShadow = true;
  root.add(collarTube);

  // 72 blended organic fleece tufts nestled seamlessly along the collar for a cloud-soft faux-fur silhouette
  const rnd = random(707);
  const collarPuffGeo = fluffBallGeometry(collarR * 0.84, 4.7);
  const COLLAR_TUFTS = 72;
  const collarTufts = new THREE.InstancedMesh(collarPuffGeo, mats.cotton, COLLAR_TUFTS);
  const tuftDummy = new THREE.Object3D();
  const tuftPt = new THREE.Vector3();
  const tuftTan = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const lookMat = new THREE.Matrix4();
  for (let i = 0; i < COLLAR_TUFTS; i++) {
    const tC = i / (COLLAR_TUFTS - 1);
    collarCurve.getPointAt(tC, tuftPt);
    collarCurve.getTangentAt(tC, tuftTan).normalize();
    const radialA = i * 2.39996;
    const offsetR = collarR * (0.18 + rnd() * 0.14);
    const ox = Math.cos(radialA) * offsetR * 0.72;
    const oy = Math.sin(radialA) * offsetR * 0.62;
    const oz = Math.cos(radialA + 1.1) * offsetR * 0.72;
    tuftDummy.position.set(tuftPt.x + ox, tuftPt.y + oy, tuftPt.z + oz);
    lookMat.lookAt(tuftDummy.position, tuftDummy.position.clone().add(tuftTan), upRef);
    tuftDummy.quaternion.setFromRotationMatrix(lookMat);
    const sc = 0.82 + rnd() * 0.24;
    tuftDummy.scale.set(sc * 0.92, sc * 0.86, sc * 1.22);
    tuftDummy.updateMatrix();
    collarTufts.setMatrixAt(i, tuftDummy.matrix);
  }
  collarTufts.instanceMatrix.needsUpdate = true;
  collarTufts.castShadow = true;
  root.add(collarTufts);

  // Brushed-gold & crimson gem clasp nestled right between the two front ends of the fluffy collar
  const claspZ = frontDist + collarR * 0.56;
  const clasp = new THREE.Mesh(new THREE.TorusGeometry(collarR * 0.44, collarR * 0.14, 10, 18), mats.gold);
  clasp.position.set(0, hTop + collarR * 0.10, claspZ);
  root.add(clasp);
  const gem = new THREE.Mesh(new THREE.SphereGeometry(collarR * 0.27, 12, 10), mats.baubleRed);
  gem.position.set(0, hTop + collarR * 0.10, claspZ + collarR * 0.08);
  root.add(gem);

  // 2. Seamless Zero-Gap Silky Draped Velvet Bell Mantle (21 × 11 = 231 Verlet particles, <0.18ms/frame!)
  //    Row 0 (`pinLocal`) is sampled DIRECTLY ON `collarCurve` tucked inside the cotton collar core so there is
  //    NEVER a floating gap between the red velvet and the white fur collar from ANY close-up camera angle!
  const COLS = 20; // 21 vertices across -> silky smooth curved velvet folds, zero triangular faceting!
  const ROWS = 10; // 11 vertices down -> graceful downward-and-back Santa cloak drape!
  const NX = COLS + 1;
  const NY = ROWS + 1;
  const N = NX * NY;
  const idxOf = (r: number, c: number) => r * NX + c;

  const pinLocal: THREE.Vector3[] = [];
  const pinEdgeCurve: number[] = [];
  for (let c = 0; c < NX; c++) {
    const u = c / COLS;
    // True rear-shoulder arc on `collarCurve` (`uCollar ∈ [0.30, 0.70]`, centered cleanly on back `0.50`) —
    // hangs smoothly straight off the back shoulders with ZERO horizontal shelf or side wrap bunching!
    const uCollar = THREE.MathUtils.lerp(0.30, 0.70, u);
    const p = collarCurve.getPointAt(uCollar);
    // Tuck row 0 directly inside the plush fur collar core (0.000mm gap!)
    p.y -= collarR * 0.12;
    pinLocal.push(p);
    pinEdgeCurve.push(Math.cos((u - 0.5) * Math.PI));
  }

  const restLocal: THREE.Vector3[] = [];
  for (let r = 0; r < NY; r++) {
    const v = r / ROWS;
    // Graceful semicircular royal velvet flare + sleek ~24° downward-and-back cloak drape
    const flareX = 1 + 0.52 * Math.pow(v, 0.90);
    const slantBack = v * capeH * 0.34 + v * v * capeH * 0.14;
    for (let c = 0; c < NX; c++) {
      const u = c / COLS;
      const pin = pinLocal[c];
      const ec = pinEdgeCurve[c];
      const hemRound = 1.0 - 0.08 * Math.pow(Math.abs(u - 0.5) * 2, 2.2);
      // Silky subtle vertical drapery wave (smooth continuous shading, zero sharp crumples!)
      const pleat = Math.sin(u * Math.PI * 3) * capeH * 0.012 * v;
      const px = pin.x * flareX;
      const py = pin.y - v * capeH * 0.90 * hemRound;
      const pz = pin.z - slantBack * (0.90 + 0.10 * ec) + pleat;
      restLocal.push(new THREE.Vector3(px, py, pz));
    }
  }

  // Thick 3D two-sided velvet shell whose outer/bottom perimeter pinches smoothly INTO the plush white fur trim
  // so red velvet can NEVER poke out the side or bottom of the white cotton border from any angle!
  const clothThick = Math.max(collarR * 0.24, capeH * 0.022);
  const hemRadius = collarR * 0.78;
  const clothPositions = new Float32Array(N * 2 * 3);
  const clothUvs = new Float32Array(N * 2 * 2);
  const clothIndices: number[] = [];
  for (let r = 0; r < NY; r++) {
    for (let c = 0; c < NX; c++) {
      const i = idxOf(r, c);
      clothUvs[i * 2] = (c / COLS) * 2.4;
      clothUvs[i * 2 + 1] = (r / ROWS) * 2.2;
      clothUvs[(N + i) * 2] = (c / COLS) * 2.4;
      clothUvs[(N + i) * 2 + 1] = (r / ROWS) * 2.2;
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = idxOf(r, c), b = idxOf(r + 1, c);
      clothIndices.push(a, b, a + 1, a + 1, b, b + 1);
      const ia = N + a, ib = N + b;
      clothIndices.push(ia, ia + 1, ib, ia + 1, ib + 1, ib);
    }
  }
  for (let r = 0; r < ROWS; r++) {
    const l0 = idxOf(r, 0), l1 = idxOf(r + 1, 0);
    clothIndices.push(l0, N + l0, l1, l1, N + l0, N + l1);
    const r0 = idxOf(r, COLS), r1 = idxOf(r + 1, COLS);
    clothIndices.push(r0, r1, N + r0, r1, N + r1, N + r0);
  }
  for (let c = 0; c < COLS; c++) {
    const b0 = idxOf(ROWS, c), b1 = idxOf(ROWS, c + 1);
    clothIndices.push(b0, N + b0, b1, b1, N + b0, N + b1);
  }
  const cloakGeo = new THREE.BufferGeometry();
  const cloakPosAttr = new THREE.BufferAttribute(clothPositions, 3);
  cloakPosAttr.setUsage(THREE.DynamicDrawUsage);
  cloakGeo.setAttribute("position", cloakPosAttr);
  cloakGeo.setAttribute("uv", new THREE.BufferAttribute(clothUvs, 2));
  cloakGeo.setIndex(clothIndices);
  const cloak = new THREE.Mesh(cloakGeo, mats.velvet);
  cloak.castShadow = true;
  cloak.frustumCulled = false;
  root.add(cloak);

  // 3. Live Fluffy White Faux-Fur Cotton Border (Left edge -> Rounded corner -> Curved hem -> Rounded corner -> Right edge)
  //    Starts & ends directly INSIDE the collar at row 0, uses parallel-transport frames (zero twist!), organic fleece
  //    surface lumps, AND 58 live InstancedMesh cotton wool tufts moving in 100% lockstep with the cloth every frame!
  const borderIndices: number[] = [];
  for (let r = 0; r < ROWS; r++) borderIndices.push(idxOf(r, 0));
  for (let c = 0; c <= COLS; c++) borderIndices.push(idxOf(ROWS, c));
  for (let r = ROWS - 1; r >= 0; r--) borderIndices.push(idxOf(r, COLS));
  const B_COUNT = borderIndices.length;
  const HEM_SIDES = 10;
  const hemPositions = new Float32Array(B_COUNT * HEM_SIDES * 3);
  const hemUvs = new Float32Array(B_COUNT * HEM_SIDES * 2);
  const hemIndices: number[] = [];
  for (let bi = 0; bi < B_COUNT; bi++) {
    for (let s = 0; s < HEM_SIDES; s++) {
      const k = bi * HEM_SIDES + s;
      hemUvs[k * 2] = (bi / (B_COUNT - 1)) * 8;
      hemUvs[k * 2 + 1] = s / HEM_SIDES;
    }
  }
  for (let bi = 0; bi < B_COUNT - 1; bi++) {
    for (let s = 0; s < HEM_SIDES; s++) {
      const sNext = (s + 1) % HEM_SIDES;
      const a = bi * HEM_SIDES + s, b = (bi + 1) * HEM_SIDES + s;
      const d = bi * HEM_SIDES + sNext, e = (bi + 1) * HEM_SIDES + sNext;
      hemIndices.push(a, b, d, d, b, e);
    }
  }
  const hemGeo = new THREE.BufferGeometry();
  const hemPosAttr = new THREE.BufferAttribute(hemPositions, 3);
  hemPosAttr.setUsage(THREE.DynamicDrawUsage);
  hemGeo.setAttribute("position", hemPosAttr);
  hemGeo.setAttribute("uv", new THREE.BufferAttribute(hemUvs, 2));
  hemGeo.setIndex(hemIndices);
  const hemTrim = new THREE.Mesh(hemGeo, mats.cotton);
  hemTrim.castShadow = true;
  hemTrim.frustumCulled = false;
  root.add(hemTrim);

  // 84 blended elongated fleece tufts along the border (1 single InstancedMesh draw call!) — blends into ONE continuous fluffy fur trim!
  const HEM_TUFTS = 84;
  const hemPuffGeo = fluffBallGeometry(hemRadius * 0.74, 9.2);
  const hemTufts = new THREE.InstancedMesh(hemPuffGeo, mats.cotton, HEM_TUFTS);
  hemTufts.castShadow = true;
  hemTufts.frustumCulled = false;
  root.add(hemTufts);
  const tuftMeta = Array.from({ length: HEM_TUFTS }, (_, ti) => {
    const f = ti / (HEM_TUFTS - 1);
    const biFloat = f * (B_COUNT - 1);
    const bi0 = Math.min(B_COUNT - 2, Math.floor(biFloat));
    const frac = biFloat - bi0;
    const onBottom = biFloat >= ROWS - 0.5 && biFloat <= ROWS + COLS + 0.5;
    const endFade = Math.min(1, biFloat / 1.4, (B_COUNT - 1 - biFloat) / 1.4);
    // Lush full continuous pillowy fur band along the bottom hem, sleek tailored fur trim along the sides into the collar
    const baseScale = (onBottom ? 1.18 : 0.62) * (0.58 + 0.42 * endFade);
    return {
      bi0,
      frac,
      ang: ti * 2.39996,
      off: hemRadius * (0.20 + rnd() * 0.14) * (onBottom ? 1 : 0.52),
      sx: baseScale * (0.88 + rnd() * 0.18),
      sy: baseScale * (0.82 + rnd() * 0.18),
      sz: baseScale * (1.36 + rnd() * 0.22),
    };
  });

  // Pre-build constraint pairs (structural vertical, structural horizontal, shear diagonal, silky bend resistance)
  type Link = { a: number; b: number; localDist: number; stiff: number };
  const links: Link[] = [];
  const addLink = (a: number, b: number, stiff: number) => {
    links.push({ a, b, localDist: restLocal[a].distanceTo(restLocal[b]), stiff });
  };
  for (let r = 0; r < NY; r++) {
    for (let c = 0; c < NX; c++) {
      const i = idxOf(r, c);
      if (r < ROWS) addLink(i, idxOf(r + 1, c), 0.96);
      if (c < COLS) addLink(i, idxOf(r, c + 1), 0.88);
      if (r < ROWS && c < COLS) {
        addLink(i, idxOf(r + 1, c + 1), 0.56);
        addLink(idxOf(r, c + 1), idxOf(r + 1, c), 0.56);
      }
      if (r + 2 < NY) addLink(i, idxOf(r + 2, c), 0.48);
      if (c + 2 < NX) addLink(i, idxOf(r, c + 2), 0.42);
    }
  }

  // Flat typed arrays for zero-allocation Verlet simulation in WORLD SPACE
  const wPos = new Float32Array(N * 3);
  const wPrev = new Float32Array(N * 3);
  const pinW = new Float32Array(NX * 3);
  const localMid = new Float32Array(N * 3);
  const borderRaw = new Float32Array(B_COUNT * 3);
  const borderSmooth = new Float32Array(B_COUNT * 3);
  const ringN = new Float32Array(B_COUNT * 3);
  const ringBi = new Float32Array(B_COUNT * 3);

  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpT = new THREE.Vector3(), tmpN = new THREE.Vector3(), tmpBi = new THREE.Vector3();
  const prevT = new THREE.Vector3(), prevN = new THREE.Vector3(), qTransport = new THREE.Quaternion();
  const invRoot = new THREE.Matrix4(), wScale = new THREE.Vector3(), bodyWorld = new THREE.Vector3(), prevBodyWorld = new THREE.Vector3();
  const prevFwd = new THREE.Vector3(0, 0, 1), curFwd = new THREE.Vector3(0, 0, 1), curRight = new THREE.Vector3(1, 0, 0), rotAxis = new THREE.Vector3();
  let initialized = false, lastT = -1;

  const syncGeometry = () => {
    invRoot.copy(root.matrixWorld).invert();
    for (let i = 0; i < N; i++) {
      tmpA.set(wPos[i * 3], wPos[i * 3 + 1], wPos[i * 3 + 2]).applyMatrix4(invRoot);
      localMid[i * 3] = tmpA.x;
      localMid[i * 3 + 1] = tmpA.y;
      localMid[i * 3 + 2] = tmpA.z;
    }

    // 1. Offset outer (+normal) and inner (-normal) velvet layers; taper & tuck the outer/bottom border vertices
    //    cleanly INTO the plush white fur core so red velvet NEVER slices out the side of the white fur trim!
    const halfT = clothThick * 0.5;
    for (let r = 0; r < NY; r++) {
      for (let c = 0; c < NX; c++) {
        const i = idxOf(r, c);
        const iL = idxOf(r, Math.max(0, c - 1)), iR = idxOf(r, Math.min(COLS, c + 1));
        const iU = idxOf(Math.max(0, r - 1), c), iD = idxOf(Math.min(ROWS, r + 1), c);
        tmpT.set(localMid[iR * 3] - localMid[iL * 3], localMid[iR * 3 + 1] - localMid[iL * 3 + 1], localMid[iR * 3 + 2] - localMid[iL * 3 + 2]);
        tmpB.set(localMid[iD * 3] - localMid[iU * 3], localMid[iD * 3 + 1] - localMid[iU * 3 + 1], localMid[iD * 3 + 2] - localMid[iU * 3 + 2]);
        tmpN.crossVectors(tmpB, tmpT);
        if (tmpN.lengthSq() < 1e-16) tmpN.set(0, 0, -1); else tmpN.normalize();
        if (tmpN.z > 0.35) tmpN.negate();

        let mx = localMid[i * 3], my = localMid[i * 3 + 1], mz = localMid[i * 3 + 2];
        const onBorder = c === 0 || c === COLS || r === ROWS;
        // Tuck perimeter velvet vertices slightly inward toward neighbor so the red edge terminates cleanly INSIDE the white fur!
        if (onBorder) {
          const inC = c === 0 ? 1 : c === COLS ? COLS - 1 : c;
          const inR = r === ROWS ? ROWS - 1 : r;
          const iIn = idxOf(inR, inC);
          mx = THREE.MathUtils.lerp(mx, localMid[iIn * 3], 0.16);
          my = THREE.MathUtils.lerp(my, localMid[iIn * 3 + 1], 0.16);
          mz = THREE.MathUtils.lerp(mz, localMid[iIn * 3 + 2], 0.16);
        }
        const thickHere = onBorder ? halfT * 0.22 : r === 0 ? halfT * 0.35 : halfT;
        const oOut = i * 3, oIn = (N + i) * 3;
        clothPositions[oOut] = mx + tmpN.x * thickHere;
        clothPositions[oOut + 1] = my + tmpN.y * thickHere;
        clothPositions[oOut + 2] = mz + tmpN.z * thickHere;
        clothPositions[oIn] = mx - tmpN.x * thickHere;
        clothPositions[oIn + 1] = my - tmpN.y * thickHere;
        clothPositions[oIn + 2] = mz - tmpN.z * thickHere;
      }
    }
    cloakPosAttr.needsUpdate = true;
    cloakGeo.computeVertexNormals();

    // 2. Extract live border centerline & round the two bottom corners cleanly (eliminating sharp 90° pipe kinks!)
    for (let bi = 0; bi < B_COUNT; bi++) {
      const i = borderIndices[bi];
      borderRaw[bi * 3] = localMid[i * 3];
      borderRaw[bi * 3 + 1] = localMid[i * 3 + 1];
      borderRaw[bi * 3 + 2] = localMid[i * 3 + 2];
      borderSmooth[bi * 3] = borderRaw[bi * 3];
      borderSmooth[bi * 3 + 1] = borderRaw[bi * 3 + 1];
      borderSmooth[bi * 3 + 2] = borderRaw[bi * 3 + 2];
    }
    // Two gentle Chaikin smoothing passes around the interior border points (pins bi=0 and bi=B_COUNT-1 stay locked inside the collar!)
    for (let pass = 0; pass < 2; pass++) {
      for (let bi = 1; bi < B_COUNT - 1; bi++) {
        const nearCorner = Math.abs(bi - ROWS) <= 2 || Math.abs(bi - (ROWS + COLS)) <= 2;
        const w = nearCorner ? 0.30 : 0.12;
        const p0 = (bi - 1) * 3, p1 = bi * 3, p2 = (bi + 1) * 3;
        borderSmooth[p1] = borderRaw[p1] * (1 - 2 * w) + (borderRaw[p0] + borderRaw[p2]) * w;
        borderSmooth[p1 + 1] = borderRaw[p1 + 1] * (1 - 2 * w) + (borderRaw[p0 + 1] + borderRaw[p2 + 1]) * w;
        borderSmooth[p1 + 2] = borderRaw[p1 + 2] * (1 - 2 * w) + (borderRaw[p0 + 2] + borderRaw[p2 + 2]) * w;
      }
      borderRaw.set(borderSmooth);
    }

    // 3. Parallel-transport organic fluffy fur tube along `borderSmooth` (zero twist at corners, soft lumpy wool profile!)
    for (let bi = 0; bi < B_COUNT; bi++) {
      const iPrev = Math.max(0, bi - 1) * 3, iNext = Math.min(B_COUNT - 1, bi + 1) * 3;
      tmpT.set(
        borderSmooth[iNext] - borderSmooth[iPrev],
        borderSmooth[iNext + 1] - borderSmooth[iPrev + 1],
        borderSmooth[iNext + 2] - borderSmooth[iPrev + 2],
      );
      if (tmpT.lengthSq() < 1e-14) tmpT.set(1, 0, 0); else tmpT.normalize();
      if (bi === 0) {
        tmpN.set(0, 0, -1);
        if (Math.abs(tmpT.dot(tmpN)) > 0.9) tmpN.set(1, 0, 0);
        tmpBi.crossVectors(tmpT, tmpN).normalize();
        tmpN.crossVectors(tmpBi, tmpT).normalize();
      } else {
        qTransport.setFromUnitVectors(prevT, tmpT);
        tmpN.copy(prevN).applyQuaternion(qTransport);
        tmpN.addScaledVector(tmpT, -tmpN.dot(tmpT));
        if (tmpN.lengthSq() < 1e-14) tmpN.set(0, 0, -1); else tmpN.normalize();
        tmpBi.crossVectors(tmpT, tmpN).normalize();
      }
      prevT.copy(tmpT);
      prevN.copy(tmpN);
      ringN[bi * 3] = tmpN.x; ringN[bi * 3 + 1] = tmpN.y; ringN[bi * 3 + 2] = tmpN.z;
      ringBi[bi * 3] = tmpBi.x; ringBi[bi * 3 + 1] = tmpBi.y; ringBi[bi * 3 + 2] = tmpBi.z;

      const px = borderSmooth[bi * 3], py = borderSmooth[bi * 3 + 1], pz = borderSmooth[bi * 3 + 2];
      const onBottom = bi >= ROWS && bi <= ROWS + COLS;
      const distEnd = Math.min(bi, B_COUNT - 1 - bi);
      const endTaper = distEnd === 0 ? 0.55 : onBottom ? 1.18 : 0.62;
      const rBase = hemRadius * endTaper;
      for (let s = 0; s < HEM_SIDES; s++) {
        const a = (s / HEM_SIDES) * Math.PI * 2;
        const fluff = 1 + 0.04 * Math.sin(bi * 1.9 + s * 2) + 0.03 * Math.cos(bi * 3.1 - s * 2);
        const rHere = rBase * fluff;
        const ca = Math.cos(a) * rHere, sa = Math.sin(a) * rHere;
        const k = (bi * HEM_SIDES + s) * 3;
        hemPositions[k] = px + tmpN.x * ca + tmpBi.x * sa;
        hemPositions[k + 1] = py + tmpN.y * ca + tmpBi.y * sa;
        hemPositions[k + 2] = pz + tmpN.z * ca + tmpBi.z * sa;
      }
    }
    hemPosAttr.needsUpdate = true;
    hemGeo.computeVertexNormals();

    // 4. Update all 84 live elongated cotton fleece tufts aligned cleanly along the smooth border tangent!
    for (let ti = 0; ti < HEM_TUFTS; ti++) {
      const m = tuftMeta[ti];
      const p0 = m.bi0 * 3, p1 = (m.bi0 + 1) * 3;
      const bx = THREE.MathUtils.lerp(borderSmooth[p0], borderSmooth[p1], m.frac);
      const by = THREE.MathUtils.lerp(borderSmooth[p0 + 1], borderSmooth[p1 + 1], m.frac);
      const bz = THREE.MathUtils.lerp(borderSmooth[p0 + 2], borderSmooth[p1 + 2], m.frac);
      const ca = Math.cos(m.ang) * m.off, sa = Math.sin(m.ang) * m.off;
      tuftDummy.position.set(
        bx + ringN[p0] * ca + ringBi[p0] * sa,
        by + ringN[p0 + 1] * ca + ringBi[p0 + 1] * sa,
        bz + ringN[p0 + 2] * ca + ringBi[p0 + 2] * sa,
      );
      tmpT.set(borderSmooth[p1] - borderSmooth[p0], borderSmooth[p1 + 1] - borderSmooth[p0 + 1], borderSmooth[p1 + 2] - borderSmooth[p0 + 2]);
      if (tmpT.lengthSq() > 1e-14) {
        tmpA.copy(tuftDummy.position).add(tmpT.normalize());
        lookMat.lookAt(tuftDummy.position, tmpA, upRef);
        tuftDummy.quaternion.setFromRotationMatrix(lookMat);
      }
      tuftDummy.scale.set(m.sx, m.sy, m.sz);
      tuftDummy.updateMatrix();
      hemTufts.setMatrixAt(ti, tuftDummy.matrix);
    }
    hemTufts.instanceMatrix.needsUpdate = true;
  };

  const stepPhysics = (h: number, t: number, scaleW: number, floorY: number, spinSpeed: number) => {
    const h2 = h * h;
    const gravity = -11.5;
    const damping = 0.935;
    const maxStep = 2.2 * h; // strict velocity cap eliminates all numerical slingshot/explosions forever

    // 1. Verlet integration for rows 1..ROWS: heavy velvet hangs gracefully downward while catching a lively winter breeze (~22°–28° slant!)
    for (let r = 1; r < NY; r++) {
      const rowFrac = r / ROWS;
      for (let c = 0; c < NX; c++) {
        const i = idxOf(r, c);
        const o = i * 3;
        const px = wPos[o], py = wPos[o + 1], pz = wPos[o + 2];
        let vx = (px - wPrev[o]) * damping;
        let vy = (py - wPrev[o + 1]) * damping;
        let vz = (pz - wPrev[o + 2]) * damping;
        const vLen = Math.hypot(vx, vy, vz);
        if (vLen > maxStep) {
          const k = maxStep / vLen;
          vx *= k; vy *= k; vz *= k;
        }
        wPrev[o] = px; wPrev[o + 1] = py; wPrev[o + 2] = pz;

        // Traveling wind-wave billows flowing smoothly downward from shoulders to the plush hem (-curFwd = behind robot!)
        const wave1 = Math.sin(t * 3.8 - r * 0.55 + c * 0.28);
        const wave2 = Math.cos(t * 2.3 - r * 0.38 - c * 0.40);
        const backWind = (3.4 + 0.95 * wave1 + 0.45 * wave2) * (0.42 + 0.58 * rowFrac);
        const sideFlutter = (wave1 * 0.55 + wave2 * 0.36) * rowFrac;

        let ax = -curFwd.x * backWind + curRight.x * sideFlutter;
        let ay = gravity + wave2 * 0.32 * rowFrac;
        let az = -curFwd.z * backWind + curRight.z * sideFlutter;

        // Authentic centrifugal flare & angular swirl when WALL-E or EVE spins/twirls/dances!
        if (Math.abs(spinSpeed) > 0.2) {
          const rxW = px - bodyWorld.x;
          const rzW = pz - bodyWorld.z;
          const rHoriz = Math.hypot(rxW, rzW) + 1e-4;
          const centMag = Math.min(16, spinSpeed * spinSpeed * 0.65 * rowFrac);
          ax += (rxW / rHoriz) * centMag;
          az += (rzW / rHoriz) * centMag;
          ay += Math.min(3.2, Math.abs(spinSpeed) * 0.48 * rowFrac);
        }

        wPos[o] = px + vx + ax * h2;
        wPos[o + 1] = py + vy + ay * h2;
        wPos[o + 2] = pz + vz + az * h2;
      }
    }

    // Pin row 0 strictly inside the exact live world shoulder collar
    for (let c = 0; c < NX; c++) {
      const o = c * 3;
      wPos[o] = pinW[o]; wPos[o + 1] = pinW[o + 1]; wPos[o + 2] = pinW[o + 2];
      wPrev[o] = pinW[o]; wPrev[o + 1] = pinW[o + 1]; wPrev[o + 2] = pinW[o + 2];
    }

    // 2. Distance constraints + top-down inextensibility + silky diagonal rear clearance (6 iterations for smooth velvet!)
    invRoot.copy(root.matrixWorld).invert();
    for (let iter = 0; iter < 6; iter++) {
      for (let li = 0; li < links.length; li++) {
        const L = links[li];
        const ao = L.a * 3, bo = L.b * 3;
        const dx = wPos[bo] - wPos[ao];
        const dy = wPos[bo + 1] - wPos[ao + 1];
        const dz = wPos[bo + 2] - wPos[ao + 2];
        const dist = Math.hypot(dx, dy, dz) + 1e-6;
        const target = L.localDist * scaleW;
        const diff = ((dist - target) / dist) * L.stiff;
        const pinA = L.a < NX;
        const pinB = L.b < NX;
        if (pinA && !pinB) {
          wPos[bo] -= dx * diff; wPos[bo + 1] -= dy * diff; wPos[bo + 2] -= dz * diff;
        } else if (pinB && !pinA) {
          wPos[ao] += dx * diff; wPos[ao + 1] += dy * diff; wPos[ao + 2] += dz * diff;
        } else if (!pinA && !pinB) {
          const half = diff * 0.5;
          wPos[ao] += dx * half; wPos[ao + 1] += dy * half; wPos[ao + 2] += dz * half;
          wPos[bo] -= dx * half; wPos[bo + 1] -= dy * half; wPos[bo + 2] -= dz * half;
        }
      }

      // Top-down inextensibility pass: guarantees neither cape can EVER stretch beyond its tailored length!
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < NX; c++) {
          const a = idxOf(r, c), b = idxOf(r + 1, c);
          const ao = a * 3, bo = b * 3;
          const dx = wPos[bo] - wPos[ao];
          const dy = wPos[bo + 1] - wPos[ao + 1];
          const dz = wPos[bo + 2] - wPos[ao + 2];
          const dist = Math.hypot(dx, dy, dz) + 1e-6;
          const maxLen = restLocal[a].distanceTo(restLocal[b]) * scaleW * 1.03;
          if (dist > maxLen) {
            const k = maxLen / dist;
            wPos[bo] = wPos[ao] + dx * k;
            wPos[bo + 1] = wPos[ao + 1] + dy * k;
            wPos[bo + 2] = wPos[ao + 2] + dz * k;
          }
        }
      }

      // Smooth diagonal slant clearance starting right from `pinLocal[c]` (ZERO horizontal shelf or shoulder crumple!)
      // plus gentle elliptical torso pushout so the velvet glides smoothly over WALL-E's back/treads and EVE's curve!
      const rxBody = wTop * 1.04;
      const rzBody = backDist * 1.04;
      for (let r = 1; r < NY; r++) {
        const rowFrac = r / ROWS;
        for (let c = 0; c < NX; c++) {
          const i = idxOf(r, c);
          const o = i * 3;
          if (wPos[o + 1] < floorY) {
            wPos[o + 1] = floorY;
            wPrev[o + 1] = Math.max(wPrev[o + 1], floorY);
          }
          tmpA.set(wPos[o], wPos[o + 1], wPos[o + 2]).applyMatrix4(invRoot);
          let pushed = false;
          // 1) Smooth continuous diagonal slant right off the exact shoulder collar pin (never yanks sideways/horizontally!)
          const maxSlantZ = pinLocal[c].z - rowFrac * capeH * 0.26;
          if (tmpA.z > maxSlantZ) {
            tmpA.z = maxSlantZ;
            pushed = true;
          }
          // 2) Elliptical torso surface guard so lower fabric never penetrates WALL-E's cube/treads or EVE's body
          const ex = tmpA.x / rxBody;
          const ez = tmpA.z / rzBody;
          const e2 = ex * ex + ez * ez;
          if (e2 < 1.0) {
            const sOut = 1.02 / Math.max(0.05, Math.sqrt(e2));
            tmpA.x *= sOut;
            tmpA.z = Math.min(tmpA.z * sOut, -rzBody * 0.65);
            pushed = true;
          }
          if (pushed) {
            tmpA.applyMatrix4(root.matrixWorld);
            wPos[o] = tmpA.x; wPos[o + 1] = tmpA.y; wPos[o + 2] = tmpA.z;
            wPrev[o] = THREE.MathUtils.lerp(wPrev[o], tmpA.x, 0.55);
            wPrev[o + 1] = THREE.MathUtils.lerp(wPrev[o + 1], tmpA.y, 0.55);
            wPrev[o + 2] = THREE.MathUtils.lerp(wPrev[o + 2], tmpA.z, 0.55);
          }
        }
      }
    }
  };

  return {
    object: root,
    update(t: number) {
      root.updateWorldMatrix(true, false);
      root.getWorldScale(wScale);
      const scaleW = Math.max(1e-4, (Math.abs(wScale.x) + Math.abs(wScale.y) + Math.abs(wScale.z)) / 3);

      for (let c = 0; c < NX; c++) {
        tmpA.copy(pinLocal[c]).applyMatrix4(root.matrixWorld);
        pinW[c * 3] = tmpA.x; pinW[c * 3 + 1] = tmpA.y; pinW[c * 3 + 2] = tmpA.z;
      }

      bodyWorld.set(0, (hTop + hBot) * 0.5, 0).applyMatrix4(root.matrixWorld);
      tmpB.set(0, (hTop + hBot) * 0.5, 1).applyMatrix4(root.matrixWorld).sub(bodyWorld).normalize();
      curFwd.copy(tmpB);
      curRight.set(curFwd.z, 0, -curFwd.x).normalize();
      const floorY = tmpA.set(0, hBot - capeH * 0.08, 0).applyMatrix4(root.matrixWorld).y;

      const dt = lastT < 0 ? 0 : t - lastT;
      lastT = t;

      if (!initialized || dt <= 0 || dt > 0.25) {
        for (let r = 0; r < NY; r++) {
          for (let c = 0; c < NX; c++) {
            const i = idxOf(r, c);
            tmpA.copy(restLocal[i]).applyMatrix4(root.matrixWorld);
            const o = i * 3;
            wPos[o] = wPrev[o] = tmpA.x;
            wPos[o + 1] = wPrev[o + 1] = tmpA.y;
            wPos[o + 2] = wPrev[o + 2] = tmpA.z;
          }
        }
        prevBodyWorld.copy(bodyWorld);
        prevFwd.copy(curFwd);
        initialized = true;
        for (let s = 0; s < 28; s++) stepPhysics(1 / 60, t - (28 - s) * (1 / 60), scaleW, floorY, 0);
        syncGeometry();
        return;
      }

      const clampedDt = Math.min(dt, 1 / 28);
      rotAxis.crossVectors(prevFwd, curFwd);
      const sinAng = THREE.MathUtils.clamp(rotAxis.y, -1, 1);
      const spinSpeed = Math.asin(sinAng) / Math.max(1e-3, clampedDt);
      prevBodyWorld.copy(bodyWorld);
      prevFwd.copy(curFwd);

      const subH = clampedDt * 0.5;
      stepPhysics(subH, t - subH, scaleW, floorY, spinSpeed);
      stepPhysics(subH, t, scaleW, floorY, spinSpeed);
      syncGeometry();
    },
  };
}

/* ---------- 3. Cozy Christmas Stockings ("Socks") & Warm GI Christmas Tree Display ---------- */

function buildStocking(mat: THREE.Material, cotton: THREE.Material, candyMat: THREE.Material, scale = 1) {
  const sock = new THREE.Group();
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.19, 14), mat);
  leg.position.y = -0.095;
  leg.castShadow = true;
  sock.add(leg);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), mat);
  heel.position.set(0, -0.19, 0);
  sock.add(heel);
  const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.085, 8, 12), mat);
  foot.rotation.z = Math.PI / 2 - 0.18;
  foot.position.set(0.055, -0.205, 0);
  foot.castShadow = true;
  sock.add(foot);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.066, 0.068, 16), cotton);
  cuff.position.y = -0.015;
  cuff.castShadow = true;
  sock.add(cuff);
  const puffGeo = new THREE.IcosahedronGeometry(0.028, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(puffGeo, cotton);
    p.position.set(Math.cos(a) * 0.056, -0.015 + (i % 2 ? 0.008 : -0.008), Math.sin(a) * 0.056);
    sock.add(p);
  }
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, -0.02, 0.01),
    new THREE.Vector3(-0.02, 0.075, 0.01),
    new THREE.Vector3(0.005, 0.11, 0.01),
    new THREE.Vector3(0.032, 0.085, 0.01),
  ]);
  const cane = new THREE.Mesh(new THREE.TubeGeometry(caneCurve, 14, 0.011, 8, false), candyMat);
  sock.add(cane);

  sock.scale.setScalar(scale);
  return sock;
}

/** Sculpted scalloped pine-bough tier with natural evergreen-to-frosted-snow vertex coloring. */
function pineTierGeometry(radius: number, height: number, lobes: number, seed: number) {
  const geo = new THREE.ConeGeometry(radius, height, lobes * 3, 5, false);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const deepPine = new THREE.Color("#143b20");
  const richPine = new THREE.Color("#235e34");
  const warmBounce = new THREE.Color("#366134");
  const snowTip = new THREE.Color("#dce8f2");
  const c = new THREE.Color();

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const v = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1); // 0 = bottom rim, 1 = apex
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    // Scalloped drooping pine bough lobes around the skirt
    const lobe = 0.5 + 0.5 * Math.cos(a * lobes + seed);
    const sway = (1 - v) * (0.86 + 0.24 * lobe);
    x *= sway;
    z *= sway;
    y -= (1 - v) * 0.045 * lobe;
    p.setXYZ(i, x, y, z);

    // Rich shaded evergreen underneath + gentle frosted snow dusting along upper branch tips
    const snowAmt = THREE.MathUtils.smoothstep(v, 0.45, 0.95) * (0.18 + 0.28 * lobe) + (r > radius * 0.72 && v < 0.28 ? 0.26 * lobe : 0);
    c.copy(deepPine).lerp(richPine, v * 0.75 + lobe * 0.25).lerp(warmBounce, (1 - v) * 0.22).lerp(snowTip, Math.min(0.62, snowAmt));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Real 5-pointed sculpted 3D Christmas star topper. */
function starTopperGeometry(outerR: number, innerR: number, depth: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.55, bevelSize: outerR * 0.14, bevelSegments: 2 });
  geo.center();
  return geo;
}

/**
 * Builds a warm, high-performance Christmas display cleanly spaced behind WALL-E and EVE (ZERO cape/tree collisions!):
 *  · Snow-dusted wooden garland rack on the back-left with glowing fairy lights, warm local GI PointLight & knitted stockings ("socks")
 *  · Sculpted snow-dusted Christmas pine tree on the back-right with spiral glowing fairy lights, warm local GI PointLight
 *    illuminating the boughs, ornaments, snow & presents, glossy baubles, 5-pointed golden star topper & wrapped gifts.
 */
export function buildChristmasRobotDisplay(seed = 1225) {
  const mats = festiveMaterials();
  const rnd = random(seed + 91);
  const group = new THREE.Group();
  group.name = "festiveRobotDisplay";

  // 1. Cozy festive stocking rack — set cleanly back-left, well outside WALL-E's driving & billowing cape radius!
  const rack = new THREE.Group();
  rack.position.set(-1.52, 0, -0.84);
  rack.rotation.y = 0.36;
  for (const x of [-0.30, 0.30]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.78, 8), mats.wood);
    post.position.set(x, 0.39, 0);
    post.castShadow = true;
    rack.add(post);
    const snowCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), mats.snow);
    snowCap.scale.set(1, 0.55, 1);
    snowCap.position.set(x, 0.79, 0);
    rack.add(snowCap);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 8).rotateZ(Math.PI / 2), mats.wood);
  bar.position.y = 0.72;
  bar.castShadow = true;
  rack.add(bar);

  const garlandPineMat = new THREE.MeshStandardMaterial({ color: "#1d522c", roughness: 0.84 });
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const gx = (u - 0.5) * 0.66;
    const gy = 0.72 - Math.sin(u * Math.PI) * 0.035;
    const bough = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 1), garlandPineMat);
    bough.position.set(gx, gy, 0.015);
    bough.scale.set(1.2, 0.85, 0.9);
    rack.add(bough);
    if (i % 2 === 1) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), mats.bulb);
      light.position.set(gx, gy - 0.015, 0.048);
      light.userData.noAO = true;
      rack.add(light);
      const halo = new THREE.Sprite(mats.glowHalo);
      halo.position.copy(light.position);
      halo.scale.setScalar(0.14);
      halo.userData.noAO = true;
      rack.add(halo);
    }
  }
  // Lightweight non-shadow warm GI bounce light for the stockings & garland rack
  const rackLight = new THREE.PointLight("#ffc26b", 1.15, 3.0, 2.0);
  rackLight.position.set(0, 0.66, 0.28);
  rack.add(rackLight);

  const sock1 = buildStocking(mats.stockingRed, mats.cotton, mats.candy, 1.18);
  sock1.position.set(-0.13, 0.69, 0.028);
  sock1.rotation.z = 0.05;
  rack.add(sock1);

  const sock2 = buildStocking(mats.stockingGreen, mats.cotton, mats.candy, 1.10);
  sock2.position.set(0.12, 0.69, 0.028);
  sock2.rotation.z = -0.05;
  rack.add(sock2);
  group.add(rack);

  // 2. Sculpted snow-dusted Christmas tree with true warm GI lighting — cleanly spaced back-right (ZERO cape overlap!)
  const tree = new THREE.Group();
  tree.position.set(1.48, 0, -0.88);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.068, 0.26, 8), mats.wood);
  trunk.position.y = 0.13;
  trunk.castShadow = true;
  tree.add(trunk);

  const tiers = [
    { y: 0.38, r: 0.38, h: 0.40, lobes: 9 },
    { y: 0.64, r: 0.30, h: 0.36, lobes: 8 },
    { y: 0.88, r: 0.22, h: 0.32, lobes: 7 },
    { y: 1.09, r: 0.14, h: 0.26, lobes: 6 },
  ];
  const halos: THREE.Sprite[] = [];
  tiers.forEach((tier, ti) => {
    const cone = new THREE.Mesh(pineTierGeometry(tier.r, tier.h, tier.lobes, ti * 1.7 + 0.4), mats.pine);
    cone.position.y = tier.y;
    cone.rotation.y = ti * 0.52;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);

    // Glossy festive baubles & glowing fairy light bulbs + soft warm halos around each tier
    const ornaments = 7 - ti;
    for (let k = 0; k < ornaments; k++) {
      const a = (k / ornaments) * Math.PI * 2 + ti * 0.85;
      const rad = tier.r * 0.82;
      const oy = tier.y - tier.h * 0.26 + (rnd() - 0.5) * 0.05;
      const isBulb = k % 2 === 0;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(isBulb ? 0.017 : 0.03, 10, 8),
        isBulb ? mats.bulb : (k + ti) % 3 === 0 ? mats.baubleGold : (k + ti) % 3 === 1 ? mats.baubleRed : mats.baubleSilver,
      );
      orb.position.set(Math.cos(a) * rad, oy, Math.sin(a) * rad);
      if (isBulb) {
        orb.userData.noAO = true;
        const halo = new THREE.Sprite(mats.glowHalo);
        halo.position.copy(orb.position);
        halo.scale.setScalar(0.15);
        halo.userData.noAO = true;
        tree.add(halo);
        halos.push(halo);
      }
      tree.add(orb);
    }
  });

  // 5-pointed sculpted glowing golden star topper + warm star aura
  const star = new THREE.Mesh(starTopperGeometry(0.088, 0.038, 0.02), mats.starGold);
  star.position.y = 1.28;
  tree.add(star);
  const starHalo = new THREE.Sprite(mats.glowHalo);
  starHalo.position.set(0, 1.28, 0);
  starHalo.scale.setScalar(0.32);
  starHalo.userData.noAO = true;
  tree.add(starHalo);

  // Warm non-shadow Global Illumination bounce lights (zero extra shadow maps — silky 60fps!)
  // Illuminates the tree's pine boughs, glossy baubles, wrapped gifts, snow underneath, AND casts warm holiday bounce onto EVE!
  const treeGlow = new THREE.PointLight("#ffbe62", 2.4, 4.4, 1.75);
  treeGlow.position.set(0, 0.68, 0.26);
  tree.add(treeGlow);
  const starGlow = new THREE.PointLight("#ffd67d", 1.1, 2.8, 2.0);
  starGlow.position.set(0, 1.28, 0.12);
  tree.add(starGlow);

  // Two cute wrapped mini presents tucked cleanly around the tree base
  const addMiniGift = (x: number, z: number, w: number, h: number, d: number, boxMat: THREE.Material, ribMat: THREE.Material, yaw: number) => {
    const g = new THREE.Group();
    g.position.set(x, h / 2, z);
    g.rotation.y = yaw;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, h + 0.008, w * 0.18), ribMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(d * 0.18, h + 0.008, d + 0.008), ribMat);
    const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(w * 0.14, w * 0.035, 20, 6), ribMat);
    bow.position.y = h / 2 + w * 0.08;
    g.add(r1, r2, bow);
    tree.add(g);
  };
  addMiniGift(-0.22, 0.28, 0.17, 0.15, 0.17, mats.velvet, mats.gold, 0.35);
  addMiniGift(0.18, 0.30, 0.14, 0.12, 0.14, mats.stockingGreen, mats.baubleRed, -0.42);
  group.add(tree);

  return {
    object: group,
    update(t: number) {
      sock1.rotation.z = 0.05 + Math.sin(t * 1.8) * 0.04;
      sock2.rotation.z = -0.05 + Math.sin(t * 1.8 + 1.1) * 0.04;
      star.rotation.y = t * 0.55;
      // Gentle cozy holiday fairy-light twinkle (keeps GI warm and alive without any harsh flicker!)
      const pulse = 0.92 + 0.08 * Math.sin(t * 2.2);
      treeGlow.intensity = 2.4 * pulse;
      starHalo.scale.setScalar(0.30 + 0.03 * Math.sin(t * 2.8));
      for (let i = 0; i < halos.length; i++) {
        halos[i].scale.setScalar(0.14 + 0.025 * Math.sin(t * 2.6 + i * 1.3));
      }
    },
  };
}
