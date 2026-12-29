// Real 3D Shooting Stars & Wish Meteors with curved parabolic sky ribbons, HDR starlight flare heads,
// detaching twinkling stardust embers, and direct synchronization hooks for Jirachi's glowing white wish tags.
import * as THREE from "three";
import type { Layer } from "./nature";

export type ShootingStarsLayer = Layer & {
  /** Immediately launches a dazzling hero shooting star across the upper sky (e.g. when tapping Jirachi). */
  triggerWishStar(time: number): void;
  /** Returns the current synchronized wish pulse (0..1) and live 3D sky position of the active hero shooting star. */
  wishPulse(time: number): { active: number; progress: number; skyTarget: THREE.Vector3 | null };
};

const TRAIL_SEGMENTS = 28;
const MAX_STARS = 5;
const SPARKS_PER_STAR = 20;
const TOTAL_SPARKS = MAX_STARS * SPARKS_PER_STAR;

function makeRng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Procedural crisp 4-point diamond star flare texture for the comet head & trailing sparkles. */
function createStarFlareTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const g = canvas.getContext("2d")!;
  const c = S / 2;

  // Soft outer celestial halo
  const halo = g.createRadialGradient(c, c, 0, c, c, c);
  halo.addColorStop(0.0, "rgba(255,255,255,1)");
  halo.addColorStop(0.16, "rgba(235,248,255,0.92)");
  halo.addColorStop(0.38, "rgba(180,224,255,0.34)");
  halo.addColorStop(1.0, "rgba(160,210,255,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, S, S);

  // Crisp anime 4-point diamond flare rays
  const drawRay = (angle: number, len: number, width: number, alpha: number) => {
    g.save();
    g.translate(c, c);
    g.rotate(angle);
    const grad = g.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.42, `rgba(235,248,255,${(alpha * 0.55).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(3)})`);
    grad.addColorStop(0.58, `rgba(235,248,255,${(alpha * 0.55).toFixed(3)})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(0, -width, len, 0);
    g.quadraticCurveTo(0, width, -len, 0);
    g.closePath();
    g.fill();
    g.restore();
  };

  drawRay(0, 60, 4.5, 0.98);
  drawRay(Math.PI / 2, 60, 4.5, 0.98);
  drawRay(Math.PI / 4, 32, 2.4, 0.52);
  drawRay(-Math.PI / 4, 32, 2.4, 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type StarSlot = {
  active: boolean;
  hero: boolean;
  startTime: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  tailSpan: number;
  width: number;
  ribbonGeo: THREE.BufferGeometry;
  ribbonMat: THREE.ShaderMaterial;
  ribbonMesh: THREE.Mesh;
  headSprite: THREE.Sprite;
  headMat: THREE.SpriteMaterial;
  curPos: THREE.Vector3;
  sparkEmitClock: number;
};

type SparkParticle = {
  alive: boolean;
  born: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  size: number;
  phase: number;
};

function evalQuadBezier(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, t: number, out: THREE.Vector3) {
  const it = 1 - t;
  out.set(
    it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x,
    it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y,
    it * it * p0.z + 2 * it * t * p1.z + t * t * p2.z,
  );
  return out;
}

export function createShootingStars(options: {
  centerY: number;
  skyTopY?: number;
  radius: number;
  night: boolean;
  jirachiMode?: boolean;
  seed?: number;
}): ShootingStarsLayer {
  const group = new THREE.Group();
  const rng = makeRng((options.seed ?? 385) ^ 0x51a7c0de);
  const flareTex = createStarFlareTexture();

  const ribbonVert = /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const ribbonFrag = /* glsl */`
    uniform float uTime;
    uniform float uAlpha;
    uniform float uNight;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      // vUv.x: 0 at tail end -> 1 at blazing comet head; vUv.y: 0..1 across ribbon width
      float along = clamp(vUv.x, 0.0, 1.0);
      float across = abs(vUv.y - 0.5) * 2.0;

      // Razor-bright incandescent center core tapering smoothly toward the tail
      float widthProfile = mix(0.22, 1.0, pow(along, 0.72));
      float core = exp(-pow(across / max(widthProfile * 0.32, 0.02), 2.0));
      float glow = exp(-pow(across / max(widthProfile * 0.92, 0.06), 2.0)) * 0.65;
      float tailFade = smoothstep(0.0, 0.22, along) * pow(along, 1.35);
      // Smooth tiny fade right at the tip so it blends into the 4-point star flare head
      float headCap = 1.0 - smoothstep(0.96, 1.0, along) * 0.15;

      // Animated twinkling stardust sparkle grain along the comet tail
      vec2 grid = vec2(floor(along * 46.0 - uTime * 14.0), floor(vUv.y * 6.0));
      float sparkle = step(0.84, hash(grid)) * (0.5 + 0.5 * sin(uTime * 18.0 + hash(grid + 3.1) * 20.0));
      float glitter = sparkle * smoothstep(0.08, 0.85, along) * (1.0 - across) * 0.85;

      // Pure white hot head -> celestial ice-cyan -> soft golden-lavender tail
      vec3 tailTint = mix(vec3(0.74, 0.88, 1.0), vec3(1.0, 0.95, 0.82), smoothstep(0.35, 0.85, along));
      vec3 hotCore = vec3(1.0, 0.995, 1.0);
      float hdrBoost = mix(1.45, 2.35, uNight);
      vec3 col = mix(tailTint, hotCore, smoothstep(0.45, 0.95, along) * 0.7 + core * 0.5) * hdrBoost;
      col += vec3(1.2, 1.3, 1.5) * glitter;

      float intensity = (core + glow + glitter * 0.45) * tailFade * headCap * uAlpha;
      if (intensity < 0.004) discard;
      gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
    }
  `;

  const slots: StarSlot[] = [];
  for (let i = 0; i < MAX_STARS; i++) {
    const vertCount = (TRAIL_SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];
    for (let s = 0; s <= TRAIL_SEGMENTS; s++) {
      const u = s / TRAIL_SEGMENTS;
      uvs[s * 4 + 0] = u;
      uvs[s * 4 + 1] = 0;
      uvs[s * 4 + 2] = u;
      uvs[s * 4 + 3] = 1;
      if (s < TRAIL_SEGMENTS) {
        const a = s * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    ribbonGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    ribbonGeo.setIndex(indices);

    const ribbonMat = new THREE.ShaderMaterial({
      vertexShader: ribbonVert,
      fragmentShader: ribbonFrag,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.visible = false;
    ribbonMesh.frustumCulled = false;
    ribbonMesh.userData.noAO = true;
    ribbonMesh.userData.noInk = true;
    group.add(ribbonMesh);

    const headMat = new THREE.SpriteMaterial({
      map: flareTex,
      color: new THREE.Color().setRGB(
        options.night ? 2.5 : 1.85,
        options.night ? 2.65 : 1.9,
        options.night ? 3.1 : 2.1,
      ),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const headSprite = new THREE.Sprite(headMat);
    headSprite.visible = false;
    headSprite.frustumCulled = false;
    headSprite.userData.noAO = true;
    headSprite.userData.noInk = true;
    group.add(headSprite);

    slots.push({
      active: false,
      hero: false,
      startTime: -99,
      duration: 1.5,
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      tailSpan: 0.34,
      width: 0.085,
      ribbonGeo,
      ribbonMat,
      ribbonMesh,
      headSprite,
      headMat,
      curPos: new THREE.Vector3(),
      sparkEmitClock: 0,
    });
  }

  // Trailing glittering stardust sparks shed along each shooting star's arc
  const sparks: SparkParticle[] = Array.from({ length: TOTAL_SPARKS }, () => ({
    alive: false,
    born: -99,
    life: 1.0,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    size: 0.14,
    phase: rng() * Math.PI * 2,
  }));
  let nextSparkIdx = 0;
  const sparkPos = new Float32Array(TOTAL_SPARKS * 3);
  const sparkAlpha = new Float32Array(TOTAL_SPARKS);
  const sparkSize = new Float32Array(TOTAL_SPARKS);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute("aAlpha", new THREE.BufferAttribute(sparkAlpha, 1));
  sparkGeo.setAttribute("aSize", new THREE.BufferAttribute(sparkSize, 1));

  const sparkMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: flareTex },
      uNight: { value: options.night ? 1 : 0 },
    },
    vertexShader: /* glsl */`
      attribute float aAlpha;
      attribute float aSize;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * (340.0 / max(-mv.z, 1.0)), 0.0, 48.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      uniform float uNight;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float boost = mix(1.35, 2.25, uNight);
        vec3 col = mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.98, 0.90), 0.35) * boost;
        gl_FragColor = vec4(col * tex.rgb * vAlpha, tex.a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.userData.noAO = true;
  sparkPoints.userData.noInk = true;
  group.add(sparkPoints);

  const skyDepthZ = -Math.max(4.6, options.radius * 3.0);
  const skyAnchorY = options.skyTopY ?? (options.centerY + Math.max(1.45, options.radius * 0.92));

  const spawnStar = (now: number, hero: boolean) => {
    const slot = slots.find(s => !s.active) ?? slots[0];
    const dir = (rng() > 0.5 ? 1 : -1);
    const spanX = (hero ? 4.8 : 3.8 + rng() * 2.6) * Math.max(0.85, Math.min(1.6, options.radius * 0.68));
    const yStart = skyAnchorY + (hero ? 0.15 + rng() * 0.35 : -0.05 + rng() * 0.65);
    const yDrop = (hero ? 0.95 + rng() * 0.45 : 0.75 + rng() * 0.75) * Math.max(0.75, Math.min(1.45, options.radius * 0.65));
    const zPlane = skyDepthZ - (hero ? rng() * 1.2 : rng() * 3.6);
    const xOffset = hero ? (rng() - 0.5) * 0.9 : (rng() - 0.5) * 3.2;

    slot.p0.set(xOffset - dir * spanX * 0.52, yStart, zPlane - 0.8);
    slot.p1.set(xOffset + dir * 0.15, yStart - yDrop * 0.34 + 0.38, zPlane + 0.35);
    slot.p2.set(xOffset + dir * spanX * 0.54, yStart - yDrop, zPlane + 0.9);

    slot.active = true;
    slot.hero = hero;
    slot.startTime = now;
    slot.duration = hero ? 1.55 : 1.15 + rng() * 0.55;
    slot.tailSpan = hero ? 0.36 : 0.28 + rng() * 0.10;
    slot.width = hero ? 0.095 : 0.062 + rng() * 0.03;
    slot.sparkEmitClock = now;
    slot.ribbonMesh.visible = true;
    slot.headSprite.visible = true;
  };

  let born = -1;
  let nextHeroAt = 0;
  let nextAmbientAt = 0;
  let lastWishTrigger = -99;
  let latestTime = 0;

  const tmpPos = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpCamDir = new THREE.Vector3(0, 0, 1);
  const activeHeroTarget = new THREE.Vector3();

  const update = (t: number, dt: number) => {
    latestTime = t;
    if (born < 0) {
      born = t;
      nextHeroAt = t + (options.jirachiMode ? 1.05 : 0.75);
      nextAmbientAt = t + (options.jirachiMode ? 4.1 : 1.85);
    }
    const safeDt = Math.min(0.08, Math.max(0, dt));

    // Scheduled hero shooting star (syncs cleanly with Jirachi's wish glow!)
    if (t >= nextHeroAt) {
      spawnStar(t, true);
      lastWishTrigger = t;
      nextHeroAt = t + (options.jirachiMode ? 7.2 + rng() * 2.2 : 3.6 + rng() * 2.4);
    }

    // Secondary ambient meteor streaks for rich starry depth
    if (t >= nextAmbientAt) {
      spawnStar(t, false);
      // Occasional twin meteor pair in standalone shooting-star mode
      if (!options.jirachiMode && rng() < 0.38) {
        spawnStar(t + 0.18, false);
      }
      nextAmbientAt = t + (options.jirachiMode ? 5.2 + rng() * 3.8 : 2.2 + rng() * 2.4);
    }

    for (const s of slots) {
      if (!s.active) continue;
      const u = (t - s.startTime) / s.duration;
      if (u < 0) continue;
      if (u >= 1 + s.tailSpan * 0.65) {
        s.active = false;
        s.ribbonMesh.visible = false;
        s.headSprite.visible = false;
        continue;
      }

      const headU = Math.min(1, u);
      const tailU = Math.max(0, u - s.tailSpan);
      const env = THREE.MathUtils.smoothstep(u, 0.0, 0.14) * (1 - THREE.MathUtils.smoothstep(u, 0.84, 1.0 + s.tailSpan * 0.6));

      evalQuadBezier(s.p0, s.p1, s.p2, headU, s.curPos);

      // Update curved 3D ribbon geometry along [tailU, headU]
      const posAttr = s.ribbonGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
        const frac = i / TRAIL_SEGMENTS;
        const sampleU = THREE.MathUtils.lerp(tailU, headU, frac);
        evalQuadBezier(s.p0, s.p1, s.p2, sampleU, tmpPos);
        evalQuadBezier(s.p0, s.p1, s.p2, Math.min(1, sampleU + 0.015), tmpNext);
        tmpTan.subVectors(tmpNext, tmpPos);
        if (tmpTan.lengthSq() < 1e-8) tmpTan.set(1, -0.2, 0);
        else tmpTan.normalize();
        // Perpendicular billboarding relative to viewer +Z direction
        tmpSide.crossVectors(tmpTan, tmpCamDir);
        if (tmpSide.lengthSq() < 1e-6) tmpSide.set(0, 1, 0);
        else tmpSide.normalize();
        const halfW = s.width * (0.28 + 0.72 * Math.pow(frac, 0.65));
        posAttr.setXYZ(i * 2, tmpPos.x - tmpSide.x * halfW, tmpPos.y - tmpSide.y * halfW, tmpPos.z - tmpSide.z * halfW);
        posAttr.setXYZ(i * 2 + 1, tmpPos.x + tmpSide.x * halfW, tmpPos.y + tmpSide.y * halfW, tmpPos.z + tmpSide.z * halfW);
      }
      posAttr.needsUpdate = true;

      s.ribbonMat.uniforms.uTime.value = t;
      s.ribbonMat.uniforms.uAlpha.value = env;

      const headAlpha = u <= 1.0 ? THREE.MathUtils.smoothstep(u, 0.0, 0.1) * (1 - THREE.MathUtils.smoothstep(u, 0.85, 1.0)) : 0;
      const headScale = (s.hero ? 0.56 : 0.38) * (0.85 + 0.25 * Math.sin(t * 22.0 + s.startTime));
      s.headSprite.position.copy(s.curPos);
      s.headSprite.scale.setScalar(headScale * (0.5 + 0.5 * headAlpha));
      s.headMat.opacity = headAlpha;
      s.headMat.rotation = t * 1.4;

      // Shed twinkling stardust embers behind the comet head
      if (u > 0.05 && u < 0.96 && t - s.sparkEmitClock >= 0.045) {
        s.sparkEmitClock = t;
        const p = sparks[nextSparkIdx];
        nextSparkIdx = (nextSparkIdx + 1) % TOTAL_SPARKS;
        p.alive = true;
        p.born = t;
        p.life = 0.75 + rng() * 0.65;
        p.pos.copy(s.curPos).add(new THREE.Vector3((rng() - 0.5) * 0.14, (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.1));
        p.vel.set((rng() - 0.5) * 0.18, -0.14 - rng() * 0.18, (rng() - 0.5) * 0.08);
        p.size = (s.hero ? 0.22 : 0.15) * (0.7 + rng() * 0.6);
      }
    }

    // Update detached twinkling stardust embers
    const spAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
    const saAttr = sparkGeo.attributes.aAlpha as THREE.BufferAttribute;
    const ssAttr = sparkGeo.attributes.aSize as THREE.BufferAttribute;
    for (let i = 0; i < TOTAL_SPARKS; i++) {
      const p = sparks[i];
      if (!p.alive) {
        saAttr.setX(i, 0);
        continue;
      }
      const age = (t - p.born) / p.life;
      if (age < 0 || age >= 1) {
        p.alive = false;
        saAttr.setX(i, 0);
        continue;
      }
      p.pos.addScaledVector(p.vel, safeDt);
      const twinkle = 0.55 + 0.45 * Math.sin(t * 16.0 + p.phase);
      const fade = THREE.MathUtils.smoothstep(age, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(age, 0.4, 1.0));
      spAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
      saAttr.setX(i, fade * twinkle);
      ssAttr.setX(i, p.size * (1 - age * 0.35));
    }
    spAttr.needsUpdate = true;
    saAttr.needsUpdate = true;
    ssAttr.needsUpdate = true;
  };

  return {
    object: group,
    update,
    triggerWishStar(time: number) {
      const now = time > 0 ? time : latestTime;
      spawnStar(now, true);
      lastWishTrigger = now;
      // Push the next scheduled hero star back smoothly so it doesn't double-fire right away
      nextHeroAt = Math.max(nextHeroAt, now + 6.5);
    },
    wishPulse(time: number) {
      const elapsed = time - lastWishTrigger;
      // 3.1-second anime wish envelope: crisp charge-up as the star appears, bright peak as it arcs, gentle fade!
      if (elapsed < 0 || elapsed > 3.1) {
        return { active: 0, progress: 0, skyTarget: null };
      }
      const progress = elapsed / 3.1;
      const up = THREE.MathUtils.smoothstep(elapsed, 0.0, 0.42);
      const down = 1 - THREE.MathUtils.smoothstep(elapsed, 2.05, 3.1);
      const heroSlot = slots.find(s => s.active && s.hero);
      if (heroSlot) activeHeroTarget.copy(heroSlot.curPos);
      return { active: up * down, progress, skyTarget: heroSlot ? activeHeroTarget : null };
    },
    dispose() {
      for (const s of slots) {
        s.ribbonGeo.dispose();
        s.ribbonMat.dispose();
        s.headMat.dispose();
      }
      sparkGeo.dispose();
      sparkMat.dispose();
      flareTex.dispose();
    },
  };
}
