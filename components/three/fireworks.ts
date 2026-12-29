// Real 3D New Year Midnight Fireworks & Golden Hand Sparkler
// Multi-stage ballistic shells (rising golden launch trail -> spherical chrysanthemum, willow & ring bursts with
// real gravity droop, air drag, golden strobe crackle & optical bloom) plus an interactive fizzing 3D bouquet sparkler.
import * as THREE from "three";
import type { Layer } from "./nature";

export type FireworksLayer = Layer & {
  /** Launches an immediate celebratory firework burst high in the sky (e.g. on tap). */
  triggerBurst(time: number): void;
};

export type SparklerLayer = Layer & {
  /** Momentarily intensifies the sparkler crackle & spray (e.g. on flower tap). */
  flare(time: number): void;
};

function makeRng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SHELL_COUNT = 6;
const SPARKS_PER_SHELL = 108;
const TOTAL_FW_SPARKS = SHELL_COUNT * SPARKS_PER_SHELL;
const TAIL_COPIES = 6; // Head + 5 trailing afterglow beads for lush sweeping chrysanthemum & willow comet arcs!
const TOTAL_FW_VERTS = TOTAL_FW_SPARKS * TAIL_COPIES;

const FW_PALETTES: readonly { core: [number, number, number]; outer: [number, number, number]; strobe: [number, number, number] }[] = [
  // Champagne Gold & Warm Willow
  { core: [1.88, 1.68, 1.05], outer: [1.82, 1.02, 0.24], strobe: [1.9, 1.85, 1.55] },
  // Rose Pink & Gold Peony
  { core: [1.9, 1.35, 1.52], outer: [1.85, 0.42, 0.78], strobe: [1.88, 1.65, 1.05] },
  // Sapphire Cyan & Starlight Silver
  { core: [1.65, 1.85, 1.92], outer: [0.38, 1.25, 1.9], strobe: [1.88, 1.9, 1.92] },
  // Royal Violet & Lavender-Gold
  { core: [1.72, 1.35, 1.9], outer: [1.12, 0.48, 1.88], strobe: [1.88, 1.72, 1.15] },
  // Emerald Mint & Champagne
  { core: [1.45, 1.9, 1.62], outer: [0.28, 1.68, 1.08], strobe: [1.88, 1.82, 1.32] },
];

type BurstStyle = "chrysanthemum" | "willow" | "ring" | "double";

type FireworkSpark = {
  pos: THREE.Vector3;
  prev1: THREE.Vector3;
  prev2: THREE.Vector3;
  prev3: THREE.Vector3;
  prev4: THREE.Vector3;
  prev5: THREE.Vector3;
  vel: THREE.Vector3;
  drag: number;
  gravity: number;
  size: number;
  phase: number;
  strobe: boolean;
  colorCore: THREE.Color;
  colorOuter: THREE.Color;
  colorStrobe: THREE.Color;
};

type FireworkShell = {
  active: boolean;
  phase: "idle" | "launch" | "burst";
  startTime: number;
  launchDur: number;
  burstDur: number;
  style: BurstStyle;
  launchStart: THREE.Vector3;
  burstPos: THREE.Vector3;
  flashMesh: THREE.Mesh;
  flashMat: THREE.ShaderMaterial;
  rocketLine: THREE.Mesh;
  rocketMat: THREE.ShaderMaterial;
  rocketGeo: THREE.BufferGeometry;
  sparkOffset: number;
};

const FW_PARTICLE_VERT = /* glsl */`
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * (640.0 / max(-mv.z, 1.0)), 2.0, 26.0);
  }
`;

const FW_PARTICLE_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * 14.0);
    float halo = exp(-r * 3.8) * 0.42;
    float mask = (core + halo) * (1.0 - smoothstep(0.68, 1.0, r));
    vec3 col = mix(vColor, vec3(1.88, 1.85, 1.78), core * 0.58) * mask * vAlpha;
    float peak = max(col.r, max(col.g, col.b));
    if (peak < 0.004) discard;
    if (peak > 1.88) col *= (1.88 / peak);
    gl_FragColor = vec4(col, clamp(mask * vAlpha, 0.0, 1.0));
  }
`;

const FLASH_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLASH_FRAG = /* glsl */`
  uniform float uAlpha;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    if (uAlpha < 0.004) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float glow = exp(-r * r * 7.5) * (1.0 - smoothstep(0.65, 1.0, r));
    float crossRay = (exp(-abs(p.x) * 3.5) * exp(-abs(p.y) * 24.0) + exp(-abs(p.y) * 3.5) * exp(-abs(p.x) * 24.0)) * 0.45;
    vec3 col = uColor * (glow + crossRay) * uAlpha;
    float peak = max(col.r, max(col.g, col.b));
    if (peak > 1.82) col *= (1.82 / peak);
    gl_FragColor = vec4(col, clamp((glow + crossRay) * uAlpha, 0.0, 1.0));
  }
`;

const ROCKET_FRAG = /* glsl */`
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    if (uAlpha < 0.004) discard;
    float along = clamp(vUv.x, 0.0, 1.0);
    float across = abs(vUv.y - 0.5) * 2.0;
    float core = exp(-across * across * 24.0);
    float fade = smoothstep(0.0, 0.25, along) * pow(along, 1.2);
    vec3 col = mix(vec3(1.65, 0.88, 0.22), vec3(1.88, 1.82, 1.45), core * 0.7 + along * 0.3) * core * fade * uAlpha;
    gl_FragColor = vec4(col, clamp(core * fade * uAlpha, 0.0, 1.0));
  }
`;

export function createFireworks(options: {
  centerY: number;
  camera?: THREE.PerspectiveCamera;
  seed?: number;
}): FireworksLayer {
  const group = new THREE.Group();
  const rng = makeRng((options.seed ?? 2027) ^ 0x7f1e9c21);

  const posArr = new Float32Array(TOTAL_FW_VERTS * 3);
  const sizeArr = new Float32Array(TOTAL_FW_VERTS);
  const alphaArr = new Float32Array(TOTAL_FW_VERTS);
  const colArr = new Float32Array(TOTAL_FW_VERTS * 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizeArr, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphaArr, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colArr, 3));

  const mat = new THREE.ShaderMaterial({
    vertexShader: FW_PARTICLE_VERT,
    fragmentShader: FW_PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.userData.noAO = true;
  points.userData.noInk = true;
  group.add(points);

  // Subtle warm sky-flash bounce light kissing the flowers during big firework bursts
  const skyLight = new THREE.PointLight("#ffd892", 0, 18, 1.4);
  skyLight.position.set(0, options.centerY + 4.5, -5.0);
  group.add(skyLight);

  const sparks: FireworkSpark[] = Array.from({ length: TOTAL_FW_SPARKS }, () => ({
    pos: new THREE.Vector3(),
    prev1: new THREE.Vector3(),
    prev2: new THREE.Vector3(),
    prev3: new THREE.Vector3(),
    prev4: new THREE.Vector3(),
    prev5: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    drag: 1.6,
    gravity: 2.2,
    size: 0.45,
    phase: rng() * Math.PI * 2,
    strobe: false,
    colorCore: new THREE.Color(),
    colorOuter: new THREE.Color(),
    colorStrobe: new THREE.Color(),
  }));

  const flashGeo = new THREE.PlaneGeometry(1, 1);
  const shells: FireworkShell[] = [];

  for (let i = 0; i < SHELL_COUNT; i++) {
    const flashMat = new THREE.ShaderMaterial({
      vertexShader: FLASH_VERT,
      fragmentShader: FLASH_FRAG,
      uniforms: {
        uAlpha: { value: 0 },
        uColor: { value: new THREE.Color(1.85, 1.55, 0.95) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.visible = false;
    flashMesh.frustumCulled = false;
    flashMesh.renderOrder = 2;
    flashMesh.userData.noAO = true;
    flashMesh.userData.noInk = true;
    group.add(flashMesh);

    const rocketGeo = new THREE.BufferGeometry();
    rocketGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(4 * 3), 3));
    rocketGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
    rocketGeo.setIndex([0, 1, 2, 1, 3, 2]);
    const rocketMat = new THREE.ShaderMaterial({
      vertexShader: FLASH_VERT,
      fragmentShader: ROCKET_FRAG,
      uniforms: { uAlpha: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const rocketLine = new THREE.Mesh(rocketGeo, rocketMat);
    rocketLine.visible = false;
    rocketLine.frustumCulled = false;
    rocketLine.renderOrder = 2;
    rocketLine.userData.noAO = true;
    rocketLine.userData.noInk = true;
    group.add(rocketLine);

    shells.push({
      active: false,
      phase: "idle",
      startTime: -99,
      launchDur: 0.55,
      burstDur: 2.35,
      style: "chrysanthemum",
      launchStart: new THREE.Vector3(),
      burstPos: new THREE.Vector3(),
      flashMesh,
      flashMat,
      rocketLine,
      rocketMat,
      rocketGeo,
      sparkOffset: i * SPARKS_PER_SHELL,
    });
  }

  const tmpFwd = new THREE.Vector3();
  const tmpLocalCam = new THREE.Vector3();
  const tmpWorldQuat = new THREE.Quaternion();
  const tmpInvGroupQuat = new THREE.Quaternion();
  const tmpCur = new THREE.Vector3();
  const tmpTail = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpView = new THREE.Vector3();
  const tmpCol = new THREE.Color();

  const computeSkyBox = (zPlane: number) => {
    const cam = options.camera;
    if (cam) {
      cam.updateMatrixWorld();
      cam.getWorldDirection(tmpFwd);
      const dist = Math.max(15, cam.position.z - zPlane);
      const halfH = dist * Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5));
      const aspect = Math.max(0.55, Math.min(2.2, cam.aspect || 1.6));
      const slopeY = tmpFwd.y / Math.max(0.25, -tmpFwd.z);
      const centerSkyY = cam.position.y + dist * slopeY;
      return { centerSkyY, halfH, halfW: halfH * aspect, dist };
    }
    const dist = Math.max(20, Math.abs(zPlane) + 7);
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(14));
    return { centerSkyY: options.centerY + 3.2, halfH, halfW: halfH * 1.6, dist };
  };

  let slotCursor = 0;
  let palCursor = Math.floor(rng() * FW_PALETTES.length);
  let sideToggle = 1;

  const initBurstParticles = (shell: FireworkShell, distScale: number) => {
    const pal = FW_PALETTES[(palCursor++) % FW_PALETTES.length];
    const pal2 = FW_PALETTES[(palCursor + 1) % FW_PALETTES.length];
    shell.flashMat.uniforms.uColor.value.setRGB(...pal.core);

    const baseSpeed = (shell.style === "willow" ? 4.4 : shell.style === "ring" ? 4.8 : 5.2) * distScale;
    const tiltX = (rng() - 0.5) * 0.5;
    const tiltY = (rng() - 0.5) * 0.5;

    for (let k = 0; k < SPARKS_PER_SHELL; k++) {
      const sp = sparks[shell.sparkOffset + k];
      sp.pos.copy(shell.burstPos);
      sp.prev1.copy(shell.burstPos);
      sp.prev2.copy(shell.burstPos);
      sp.prev3.copy(shell.burstPos);
      sp.prev4.copy(shell.burstPos);
      sp.prev5.copy(shell.burstPos);

      // Fibonacci sphere or tilted celestial ring or double-shell peony!
      let vx = 0, vy = 0, vz = 0;
      let speed = baseSpeed;
      let usePal = pal;

      if (shell.style === "ring" && k < 56) {
        const ang = (k / 56) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const r = 0.94 + rng() * 0.12;
        const rx = Math.cos(ang) * r;
        const ry = Math.sin(ang) * r;
        const rz = (rng() - 0.5) * 0.12;
        vx = rx * Math.cos(tiltY) + rz * Math.sin(tiltY);
        vy = ry * Math.cos(tiltX) - rz * Math.sin(tiltX);
        vz = -rx * Math.sin(tiltY) + ry * Math.sin(tiltX) + rz;
        speed = baseSpeed * (0.95 + rng() * 0.15);
      } else {
        const y = 1 - ((k + 0.5) / SPARKS_PER_SHELL) * 2;
        const radius = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = k * 2.399963229728653 + rng() * 0.25;
        vx = Math.cos(theta) * radius;
        vy = y;
        vz = Math.sin(theta) * radius;
        if (shell.style === "double" && k % 3 === 0) {
          speed = baseSpeed * (0.48 + rng() * 0.14);
          usePal = pal2;
        } else {
          speed = baseSpeed * (0.76 + rng() * 0.36);
        }
      }

      sp.vel.set(vx * speed, vy * speed, vz * speed * 0.55);
      sp.drag = shell.style === "willow" ? 1.15 : 1.75;
      sp.gravity = (shell.style === "willow" ? 2.85 : 1.95) * distScale;
      sp.size = (shell.style === "willow" ? 0.72 : 0.64) * distScale * (0.78 + rng() * 0.52);
      sp.phase = rng() * Math.PI * 2;
      sp.strobe = rng() < 0.48;
      sp.colorCore.setRGB(...usePal.core);
      sp.colorOuter.setRGB(...usePal.outer);
      sp.colorStrobe.setRGB(...usePal.strobe);
    }
  };

  const launchShell = (now: number, immediateBurst = false, laneBias?: number) => {
    const shell = shells[slotCursor];
    slotCursor = (slotCursor + 1) % SHELL_COUNT;

    const zPlane = -(22 + rng() * 9);
    const sky = computeSkyBox(zPlane);
    sideToggle = -sideToggle;
    const lane = laneBias ?? (sideToggle * (0.34 + rng() * 0.44));
    const bx = lane * sky.halfW;
    const by = sky.centerSkyY + sky.halfH * (0.28 + rng() * 0.46);

    shell.burstPos.set(bx, by, zPlane);
    shell.launchStart.set(bx + (rng() - 0.5) * 1.4, sky.centerSkyY - sky.halfH * 0.72, zPlane - 1.2);

    const styles: BurstStyle[] = ["chrysanthemum", "willow", "double", "ring"];
    shell.style = styles[Math.floor(rng() * styles.length)];
    shell.active = true;
    shell.launchDur = immediateBurst ? 0.01 : 0.46 + rng() * 0.22;
    shell.burstDur = shell.style === "willow" ? 2.65 : 2.15 + rng() * 0.4;
    shell.startTime = now;
    shell.phase = immediateBurst ? "burst" : "launch";

    const distScale = sky.dist / 30;
    initBurstParticles(shell, distScale);
    shell.flashMesh.position.copy(shell.burstPos);
    shell.flashMesh.scale.setScalar(5.8 * distScale);
    shell.flashMesh.visible = true;
    shell.rocketLine.visible = !immediateBurst;
  };

  let born = -1;
  let nextLaunchAt = 0;
  let latestTime = 0;

  const update = (t: number, dt: number) => {
    latestTime = t;
    if (born < 0) {
      born = t;
      // Launch an opening celebratory trio immediately so the New Year sky is alive right away!
      launchShell(t, true, -0.46);
      launchShell(t + 0.15, false, 0.48);
      launchShell(t + 0.55, false, 0.04);
      nextLaunchAt = t + 1.35;
    }
    const safeDt = Math.min(0.06, Math.max(0, dt));

    if (t >= nextLaunchAt) {
      launchShell(t, false);
      if (rng() < 0.35) launchShell(t + 0.22, false);
      nextLaunchAt = t + 1.05 + rng() * 1.15;
    }

    group.updateWorldMatrix(true, false);
    const cam = options.camera;
    if (cam) {
      tmpLocalCam.copy(cam.position);
      group.worldToLocal(tmpLocalCam);
      group.getWorldQuaternion(tmpInvGroupQuat).invert();
      tmpWorldQuat.copy(tmpInvGroupQuat).multiply(cam.quaternion);
    } else {
      tmpLocalCam.set(0, options.centerY, 8);
      tmpWorldQuat.identity();
    }

    let skyFlashSum = 0;

    for (const s of shells) {
      if (!s.active) {
        s.flashMesh.visible = false;
        s.rocketLine.visible = false;
        for (let k = 0; k < SPARKS_PER_SHELL; k++) {
          const baseV = (s.sparkOffset + k) * TAIL_COPIES;
          for (let c = 0; c < TAIL_COPIES; c++) alphaArr[baseV + c] = 0;
        }
        continue;
      }

      const elapsed = t - s.startTime;
      if (elapsed < 0) {
        s.flashMesh.visible = false;
        s.rocketLine.visible = false;
        for (let k = 0; k < SPARKS_PER_SHELL; k++) {
          const baseV = (s.sparkOffset + k) * TAIL_COPIES;
          for (let c = 0; c < TAIL_COPIES; c++) alphaArr[baseV + c] = 0;
        }
        continue;
      }

      if (elapsed < s.launchDur) {
        s.phase = "launch";
        const u = elapsed / s.launchDur;
        const ease = 1 - Math.pow(1 - u, 1.8);
        const tailEase = 1 - Math.pow(1 - Math.max(0, u - 0.28), 1.8);
        tmpCur.lerpVectors(s.launchStart, s.burstPos, ease);
        tmpTail.lerpVectors(s.launchStart, s.burstPos, tailEase);
        tmpTan.subVectors(tmpCur, tmpTail);
        if (tmpTan.lengthSq() < 1e-6) tmpTan.set(0, 1, 0);
        else tmpTan.normalize();
        tmpView.subVectors(tmpLocalCam, tmpCur).normalize();
        tmpSide.crossVectors(tmpTan, tmpView).normalize();
        const hw = 0.08;
        const rPos = s.rocketGeo.attributes.position as THREE.BufferAttribute;
        rPos.setXYZ(0, tmpTail.x - tmpSide.x * hw, tmpTail.y - tmpSide.y * hw, tmpTail.z - tmpSide.z * hw);
        rPos.setXYZ(1, tmpTail.x + tmpSide.x * hw, tmpTail.y + tmpSide.y * hw, tmpTail.z + tmpSide.z * hw);
        rPos.setXYZ(2, tmpCur.x - tmpSide.x * hw, tmpCur.y - tmpSide.y * hw, tmpCur.z - tmpSide.z * hw);
        rPos.setXYZ(3, tmpCur.x + tmpSide.x * hw, tmpCur.y + tmpSide.y * hw, tmpCur.z + tmpSide.z * hw);
        rPos.needsUpdate = true;
        s.rocketMat.uniforms.uAlpha.value = Math.sin(u * Math.PI) * 0.92;
        s.rocketLine.visible = true;
        s.flashMesh.visible = false;

        for (let k = 0; k < SPARKS_PER_SHELL; k++) {
          const baseV = (s.sparkOffset + k) * TAIL_COPIES;
          for (let c = 0; c < TAIL_COPIES; c++) alphaArr[baseV + c] = 0;
        }
        continue;
      }

      // Stage 2: Explosive 3D chrysanthemum / willow / ring burst!
      const bAge = (elapsed - s.launchDur) / s.burstDur;
      if (bAge >= 1) {
        s.active = false;
        s.phase = "idle";
        s.flashMesh.visible = false;
        s.rocketLine.visible = false;
        for (let k = 0; k < SPARKS_PER_SHELL; k++) {
          const baseV = (s.sparkOffset + k) * TAIL_COPIES;
          for (let c = 0; c < TAIL_COPIES; c++) alphaArr[baseV + c] = 0;
        }
        continue;
      }

      s.phase = "burst";
      s.rocketLine.visible = false;

      // Crisp bloom flash right at detonation
      const flashAlpha = Math.max(0, 1 - bAge / 0.24);
      s.flashMesh.visible = flashAlpha > 0.01;
      s.flashMesh.quaternion.copy(tmpWorldQuat);
      s.flashMat.uniforms.uAlpha.value = flashAlpha * flashAlpha * 0.92;
      skyFlashSum += flashAlpha * flashAlpha;

      for (let k = 0; k < SPARKS_PER_SHELL; k++) {
        const sp = sparks[s.sparkOffset + k];
        if (safeDt > 0) {
          sp.prev5.copy(sp.prev4);
          sp.prev4.copy(sp.prev3);
          sp.prev3.copy(sp.prev2);
          sp.prev2.copy(sp.prev1);
          sp.prev1.copy(sp.pos);
          const damp = Math.exp(-sp.drag * safeDt);
          sp.vel.multiplyScalar(damp);
          sp.vel.y -= sp.gravity * safeDt;
          sp.pos.addScaledVector(sp.vel, safeDt);
        }

        // Smooth fade-out + celebratory crackling golden strobe twinkle near the end of each burst!
        let fade = THREE.MathUtils.smoothstep(bAge, 0, 0.04) * (1 - THREE.MathUtils.smoothstep(bAge, 0.56, 1.0));
        if (sp.strobe && bAge > 0.45) {
          const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 24.0 + sp.phase), 2.0);
          fade *= twinkle;
        }

        tmpCol.copy(sp.colorCore).lerp(sp.colorOuter, THREE.MathUtils.smoothstep(bAge, 0.08, 0.55));
        if (sp.strobe && bAge > 0.55) {
          tmpCol.lerp(sp.colorStrobe, 0.45);
        }

        const trailPts = [sp.pos, sp.prev1, sp.prev2, sp.prev3, sp.prev4, sp.prev5];
        const baseV = (s.sparkOffset + k) * TAIL_COPIES;
        for (let c = 0; c < TAIL_COPIES; c++) {
          const vi = baseV + c;
          const pt = trailPts[c];
          const w = c === 0 ? 1.0 : Math.pow(1 - c / TAIL_COPIES, 1.45) * 0.85;
          posArr[vi * 3 + 0] = pt.x;
          posArr[vi * 3 + 1] = pt.y;
          posArr[vi * 3 + 2] = pt.z;
          sizeArr[vi] = sp.size * (1 - bAge * 0.32) * (c === 0 ? 1.0 : 0.78 - c * 0.07);
          alphaArr[vi] = fade * w;
          colArr[vi * 3 + 0] = tmpCol.r;
          colArr[vi * 3 + 1] = tmpCol.g;
          colArr[vi * 3 + 2] = tmpCol.b;
        }
      }
    }

    skyLight.intensity = Math.min(2.4, skyFlashSum * 1.45);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  };

  return {
    object: group,
    update,
    triggerBurst(time: number) {
      const now = time > 0 ? time : latestTime;
      launchShell(now, false);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      flashGeo.dispose();
      for (const s of shells) {
        s.flashMat.dispose();
        s.rocketGeo.dispose();
        s.rocketMat.dispose();
      }
    },
  };
}

// ============================================================================
// 3D NEW YEAR GOLDEN FIZZING SPARKLER WAND (tucked cleanly beside bouquet/flowers!)
// ============================================================================

const SPARKLER_PARTICLES = 96;

type SparklerMote = {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
};

export function createNewYearSparkler(options: {
  origin: THREE.Vector3;
  tiltZ?: number;
  scale?: number;
  seed?: number;
}): SparklerLayer {
  const group = new THREE.Group();
  const rng = makeRng((options.seed ?? 77) ^ 0x5ba8c1e);
  const sc = options.scale ?? 1;

  // Sleek metallic wire stick + charcoal-gold pyrotechnic tip tilted gracefully beside the blooms
  const wand = new THREE.Group();
  wand.position.copy(options.origin);
  wand.rotation.z = options.tiltZ ?? -0.24;
  wand.rotation.x = 0.08;
  group.add(wand);

  const wireGeo = new THREE.CylinderGeometry(0.006 * sc, 0.007 * sc, 0.82 * sc, 8);
  const wireMat = new THREE.MeshStandardMaterial({ color: "#8e949e", metalness: 0.85, roughness: 0.28 });
  const wire = new THREE.Mesh(wireGeo, wireMat);
  wire.position.y = 0.41 * sc;
  wand.add(wire);

  const coatGeo = new THREE.CylinderGeometry(0.015 * sc, 0.016 * sc, 0.30 * sc, 10);
  const coatMat = new THREE.MeshStandardMaterial({ color: "#4a433d", metalness: 0.25, roughness: 0.82 });
  const coat = new THREE.Mesh(coatGeo, coatMat);
  coat.position.y = 0.68 * sc;
  wand.add(coat);

  // Blazing white-gold fizzing tip corona
  const tipLocal = new THREE.Vector3(0, 0.84 * sc, 0);
  const tipFlareGeo = new THREE.PlaneGeometry(0.42 * sc, 0.42 * sc);
  const tipFlareMat = new THREE.ShaderMaterial({
    vertexShader: FLASH_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float rays = pow(abs(sin(ang * 9.0 + uTime * 22.0)), 6.0) * exp(-r * 3.6);
        float core = exp(-r * r * 18.0) * 1.6 + exp(-r * 4.2) * 0.55;
        float mask = (core + rays * 0.85) * (1.0 - smoothstep(0.7, 1.0, r)) * (0.9 + uBoost * 0.45);
        vec3 col = mix(vec3(1.85, 1.15, 0.28), vec3(1.9, 1.86, 1.55), clamp(core, 0.0, 1.0)) * mask;
        float peak = max(col.r, max(col.g, col.b));
        if (peak > 1.88) col *= (1.88 / peak);
        gl_FragColor = vec4(col, clamp(mask, 0.0, 1.0));
      }
    `,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const tipFlare = new THREE.Mesh(tipFlareGeo, tipFlareMat);
  tipFlare.position.copy(tipLocal);
  tipFlare.userData.noAO = true;
  tipFlare.userData.noInk = true;
  wand.add(tipFlare);

  const tipLight = new THREE.PointLight("#ffd67a", 1.8, 4.2, 2);
  tipLight.position.copy(tipLocal);
  wand.add(tipLight);

  // Physical ballistic golden micro-sparks spraying continuously from the glowing sparkler tip!
  const motes: SparklerMote[] = Array.from({ length: SPARKLER_PARTICLES }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    age: rng(),
    life: 0.24 + rng() * 0.34,
    size: 0.07 + rng() * 0.07,
  }));
  const spPos = new Float32Array(SPARKLER_PARTICLES * 3);
  const spSize = new Float32Array(SPARKLER_PARTICLES);
  const spAlpha = new Float32Array(SPARKLER_PARTICLES);
  const spCol = new Float32Array(SPARKLER_PARTICLES * 3);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute("aSize", new THREE.BufferAttribute(spSize, 1));
  spGeo.setAttribute("aAlpha", new THREE.BufferAttribute(spAlpha, 1));
  spGeo.setAttribute("aColor", new THREE.BufferAttribute(spCol, 3));

  const spMat = new THREE.ShaderMaterial({
    vertexShader: FW_PARTICLE_VERT,
    fragmentShader: FW_PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const spPoints = new THREE.Points(spGeo, spMat);
  spPoints.frustumCulled = false;
  spPoints.renderOrder = 4;
  spPoints.userData.noAO = true;
  spPoints.userData.noInk = true;
  wand.add(spPoints);

  let flareUntil = -99;

  const respawnMote = (m: SparklerMote, boost: number) => {
    m.pos.copy(tipLocal);
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const speed = (0.75 + rng() * 1.45) * sc * (1 + boost * 0.5);
    m.vel.set(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.cos(phi) * speed + 0.35 * sc,
      Math.sin(phi) * Math.sin(theta) * speed,
    );
    m.age = 0;
    m.life = 0.22 + rng() * 0.32;
    m.size = (0.06 + rng() * 0.075) * sc;
  };
  for (const m of motes) respawnMote(m, 0);

  const update = (t: number, dt: number) => {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    const boost = Math.max(0, flareUntil - t);
    tipFlareMat.uniforms.uTime.value = t;
    tipFlareMat.uniforms.uBoost.value = Math.min(1, boost);
    tipFlare.rotation.z = t * 5.0;
    tipLight.intensity = (1.55 + Math.sin(t * 37.0) * 0.35 + Math.sin(t * 61.0) * 0.2) * (1 + Math.min(1, boost) * 0.5);

    for (let i = 0; i < SPARKLER_PARTICLES; i++) {
      const m = motes[i];
      m.age += safeDt / m.life;
      if (m.age >= 1) respawnMote(m, Math.min(1, boost));
      m.vel.y -= 2.4 * sc * safeDt;
      m.vel.multiplyScalar(Math.exp(-2.2 * safeDt));
      m.pos.addScaledVector(m.vel, safeDt);

      const fade = (1 - m.age) * (0.7 + 0.3 * Math.sin(t * 45 + i * 3.1));
      spPos[i * 3 + 0] = m.pos.x;
      spPos[i * 3 + 1] = m.pos.y;
      spPos[i * 3 + 2] = m.pos.z;
      spSize[i] = m.size * (1 - m.age * 0.4);
      spAlpha[i] = fade;
      // Blazing white-gold at birth -> rich fiery amber-orange at tail
      spCol[i * 3 + 0] = 1.88;
      spCol[i * 3 + 1] = THREE.MathUtils.lerp(1.75, 0.78, m.age);
      spCol[i * 3 + 2] = THREE.MathUtils.lerp(1.15, 0.14, m.age);
    }
    (spGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (spGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (spGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (spGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  };

  return {
    object: group,
    update,
    flare(time: number) {
      flareUntil = time + 1.4;
    },
    dispose() {
      wireGeo.dispose();
      wireMat.dispose();
      coatGeo.dispose();
      coatMat.dispose();
      tipFlareGeo.dispose();
      tipFlareMat.dispose();
      spGeo.dispose();
      spMat.dispose();
    },
  };
}
