// Real 3D Floating Wish Sky Lanterns (Tangled / Yi Peng style warm glowing rice-paper lanterns)
// Rising gently into the starry night sky with organic cross-breeze sway, translucent candlelight paper glow,
// bamboo collar rings, and soft golden halo cores.
import * as THREE from "three";
import type { Layer } from "./nature";

function makeRng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LANTERN_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const LANTERN_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uPhase;
  uniform float uAlpha;
  uniform vec3 uWarmColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    if (uAlpha < 0.005) discard;
    // vUv.y: 0 = bottom bamboo opening (brightest candle flame!) -> 1 = rounded top crown (rich amber vermilion)
    float h = clamp(vUv.y, 0.0, 1.0);
    // Authentic handmade vertical bamboo ribs & subtle paper grain
    float ribs = 0.88 + 0.12 * cos(vUv.x * 6.2831853 * 8.0);
    float flicker = 0.92 + 0.08 * sin(uTime * 6.8 + uPhase) * sin(uTime * 11.3 + uPhase * 1.7);

    // Subsurface backlit candle glow: blazing warm cream-gold near the flame, deepening to warm tangerine-amber at the crown!
    vec3 flameHeart = vec3(1.88, 1.65, 1.08);
    vec3 midAmber = uWarmColor * 1.48;
    vec3 topCrimson = vec3(1.18, 0.40, 0.10);

    vec3 col = mix(flameHeart, midAmber, smoothstep(0.06, 0.56, h));
    col = mix(col, topCrimson, smoothstep(0.54, 1.0, h));

    // Gentle Fresnel rim warmth so each 3D lantern reads sculpted & glowing
    float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
    float centerGlow = pow(ndv, 0.45) * 0.35 + 0.65;
    col *= ribs * flicker * centerGlow;

    // Soft-compress peak below GlintPass's 2.0 grid threshold so OpticalBloomPass creates silky golden halos!
    float peak = max(col.r, max(col.g, col.b));
    if (peak > 1.84) col *= (1.84 / peak);

    gl_FragColor = vec4(col, uAlpha);
  }
`;

const HALO_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAG = /* glsl */`
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    if (uAlpha < 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float glow = exp(-r * r * 5.2) * (1.0 - smoothstep(0.55, 1.0, r));
    vec3 col = mix(vec3(1.35, 0.62, 0.16), vec3(1.75, 1.38, 0.72), exp(-r * 3.0)) * glow * 0.58 * uAlpha;
    gl_FragColor = vec4(col, clamp(glow * 0.58 * uAlpha, 0.0, 1.0));
  }
`;

type FloatingLantern = {
  root: THREE.Group;
  paperMat: THREE.ShaderMaterial;
  haloMat: THREE.ShaderMaterial;
  haloMesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  y: number;
  minY: number;
  maxY: number;
  riseSpeed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spinSpeed: number;
};

/** Builds a sculpted 3D Tangled / Yi Peng floating paper lantern LatheGeometry (normalized height ~1.0). */
export function buildSkyLanternGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.19, 0.00),
    new THREE.Vector2(0.23, 0.12),
    new THREE.Vector2(0.29, 0.34),
    new THREE.Vector2(0.32, 0.58),
    new THREE.Vector2(0.30, 0.78),
    new THREE.Vector2(0.22, 0.92),
    new THREE.Vector2(0.10, 0.99),
    new THREE.Vector2(0.00, 1.00),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

export function createSkyLanterns(options: {
  floor: number;
  centerY: number;
  radius: number;
  count?: number;
  camera?: THREE.PerspectiveCamera;
  seed?: number;
}): Layer {
  const group = new THREE.Group();
  const rng = makeRng((options.seed ?? 2027) ^ 0x41a7e95);
  const count = options.count ?? 28;

  const bodyGeo = buildSkyLanternGeometry();
  const rimGeo = new THREE.TorusGeometry(0.195, 0.012, 8, 18);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: "#3d2614", roughness: 0.85, metalness: 0.1 });
  const flameGeo = new THREE.SphereGeometry(0.065, 10, 8);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.55, 1.0), toneMapped: false });
  const haloGeo = new THREE.PlaneGeometry(1.55, 1.55);

  const warmHues = [
    new THREE.Color(1.12, 0.62, 0.22),
    new THREE.Color(1.16, 0.72, 0.28),
    new THREE.Color(1.08, 0.52, 0.18),
    new THREE.Color(1.18, 0.68, 0.34),
  ];

  const lanterns: FloatingLantern[] = [];
  const minSpreadX = Math.max(4.5, options.radius * 2.8);

  for (let i = 0; i < count; i++) {
    const root = new THREE.Group();
    const depthTier = i < count * 0.28 ? 0 : i < count * 0.68 ? 1 : 2;
    const z = depthTier === 0
      ? -(4.2 + rng() * 4.0)
      : depthTier === 1
        ? -(8.8 + rng() * 7.5)
        : -(16.5 + rng() * 11.0);

    // Keep the center foreground clear right in front of the bouquet/Jirachi for closer lanterns
    let x = (rng() - 0.5) * (depthTier === 0 ? minSpreadX * 2.1 : depthTier === 1 ? minSpreadX * 3.4 : minSpreadX * 5.2);
    if (depthTier === 0 && Math.abs(x) < Math.max(1.55, options.radius * 0.95)) {
      x = (x >= 0 ? 1 : -1) * (Math.max(1.65, options.radius * 1.05) + rng() * 1.8);
    }

    const scale = (depthTier === 0 ? 0.42 + rng() * 0.16 : depthTier === 1 ? 0.54 + rng() * 0.24 : 0.72 + rng() * 0.32);
    const minY = options.floor + (depthTier === 0 ? 0.75 : 1.0);
    const maxY = options.centerY + (depthTier === 0 ? 4.8 : depthTier === 1 ? 7.8 : 12.2);
    const startY = THREE.MathUtils.lerp(minY, maxY, rng());
    const phase = rng() * Math.PI * 2;

    const paperMat = new THREE.ShaderMaterial({
      vertexShader: LANTERN_VERT,
      fragmentShader: LANTERN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: phase },
        uAlpha: { value: 1 },
        uWarmColor: { value: warmHues[i % warmHues.length].clone() },
      },
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const body = new THREE.Mesh(bodyGeo, paperMat);
    body.userData.noAO = true;
    body.userData.noInk = true;
    root.add(body);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.01;
    rim.userData.noAO = true;
    root.add(rim);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.12;
    flame.userData.noAO = true;
    root.add(flame);

    const haloMat = new THREE.ShaderMaterial({
      vertexShader: HALO_VERT,
      fragmentShader: HALO_FRAG,
      uniforms: { uAlpha: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.42;
    haloMesh.userData.noAO = true;
    haloMesh.userData.noInk = true;
    root.add(haloMesh);

    root.scale.setScalar(scale);
    root.position.set(x, startY, z);
    group.add(root);

    lanterns.push({
      root,
      paperMat,
      haloMat,
      haloMesh,
      baseX: x,
      baseZ: z,
      y: startY,
      minY,
      maxY,
      riseSpeed: (0.14 + rng() * 0.14) * (depthTier === 2 ? 1.35 : 1.0),
      swayAmp: 0.24 + rng() * 0.34,
      swayFreq: 0.35 + rng() * 0.35,
      phase,
      spinSpeed: (rng() - 0.5) * 0.22,
    });
  }

  const tmpInvQ = new THREE.Quaternion();
  const tmpCamQ = new THREE.Quaternion();

  const update = (t: number, dt: number) => {
    const safeDt = Math.min(0.08, Math.max(0, dt));
    group.updateWorldMatrix(true, false);
    if (options.camera) {
      group.getWorldQuaternion(tmpInvQ).invert();
      tmpCamQ.copy(tmpInvQ).multiply(options.camera.quaternion);
    } else {
      tmpCamQ.identity();
    }

    for (const l of lanterns) {
      l.y += l.riseSpeed * safeDt;
      if (l.y > l.maxY) l.y = l.minY;

      const progress = (l.y - l.minY) / Math.max(0.01, l.maxY - l.minY);
      const alpha =
        THREE.MathUtils.smoothstep(progress, 0.0, 0.12) *
        (1 - THREE.MathUtils.smoothstep(progress, 0.84, 1.0));

      const swayX = Math.sin(t * l.swayFreq + l.phase) * l.swayAmp;
      const swayZ = Math.cos(t * l.swayFreq * 0.75 + l.phase * 1.3) * l.swayAmp * 0.45;
      l.root.position.set(l.baseX + swayX, l.y, l.baseZ + swayZ);
      l.root.rotation.set(
        Math.sin(t * 0.7 + l.phase) * 0.06,
        t * l.spinSpeed + l.phase,
        Math.cos(t * 0.65 + l.phase) * 0.07,
      );

      // Keep the warm glow halo facing the camera cleanly
      l.haloMesh.quaternion.copy(l.root.quaternion).invert().multiply(tmpCamQ);
      l.paperMat.uniforms.uTime.value = t;
      l.paperMat.uniforms.uAlpha.value = alpha;
      l.haloMat.uniforms.uAlpha.value = alpha;
    }
  };

  return {
    object: group,
    update,
    dispose() {
      bodyGeo.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      flameGeo.dispose();
      flameMat.dispose();
      haloGeo.dispose();
      for (const l of lanterns) {
        l.paperMat.dispose();
        l.haloMat.dispose();
      }
    },
  };
}
