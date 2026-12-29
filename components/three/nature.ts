// Sky and weather layers that wrap around any arrangement: rain with splashes, drifting clouds,
// snow, ground mist, twinkling shimmer and a starry night. Each is one or two draw calls.
import * as THREE from "three";
import { paint, random, softDisc } from "./flora";

export type Layer = { object: THREE.Object3D; update(t: number, dt: number): void; dispose(): void };
/** A horizontal surface in world space where rain lands and splashes. */
export type Surface = { y: number; radius: number; x: number; z: number };

function cloudTexture(seed: number) {
  const rnd = random(seed);
  return paint(256, (g, s) => {
    for (let i = 0; i < 14; i++) {
      const x = s * (0.28 + rnd() * 0.44), y = s * (0.35 + rnd() * 0.3), r = s * (0.14 + rnd() * 0.16);
      const puff = g.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, "rgba(255,255,255,0.55)"); puff.addColorStop(0.6, "rgba(255,255,255,0.22)"); puff.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = puff; g.fillRect(0, 0, s, s);
    }
  });
}

function starSprite() {
  return paint(64, (g, s) => {
    const c = s / 2, glow = g.createRadialGradient(c, c, 0, c, c, c);
    glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(0.15, "rgba(255,255,255,0.7)"); glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow; g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.beginPath(); g.moveTo(c, 2); g.lineTo(c + 2.5, c); g.lineTo(c, s - 2); g.lineTo(c - 2.5, c); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(2, c); g.lineTo(c, c - 2.5); g.lineTo(s - 2, c); g.lineTo(c, c + 2.5); g.closePath(); g.fill();
  });
}

export function rain(options: { count: number; top: number; floor: number; surface: Surface; night: boolean }): Layer {
  const { count, top, floor, surface } = options, rnd = random(31);
  const drops = Array.from({ length: count }, () => ({ x: (rnd() - 0.5) * 6.5, z: -1.8 + rnd() * 3.6, y: floor + rnd() * (top - floor), speed: 5 + rnd() * 2.5 }));
  // Each drop is a thin streak; all of them are one instanced draw call.
  const geometry = new THREE.PlaneGeometry(0.011, 0.26);
  const material = new THREE.MeshBasicMaterial({ color: options.night ? "#c3d2f0" : "#7d93b8", transparent: true, opacity: options.night ? 0.55 : 0.5, depthWrite: false, side: THREE.DoubleSide });
  const lines = new THREE.InstancedMesh(geometry, material, count);
  lines.frustumCulled = false; // drops move every frame; a bounds check taken at the start would hide them
  const matrix = new THREE.Matrix4(), tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.12), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();

  // Splash rings where drops meet the water (or the pedestal).
  const group = new THREE.Group();
  group.add(lines);
  const ringGeometry = new THREE.RingGeometry(0.7, 1, 24).rotateX(-Math.PI / 2);
  const splashes = Array.from({ length: 18 }, (_, i) => {
    const mesh = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    mesh.userData.phase = i / 18;
    group.add(mesh);
    return mesh;
  });
  const land = (y: number, x: number, z: number) => Math.hypot(x - surface.x, z - surface.z) < surface.radius ? surface.y : floor;

  return {
    object: group,
    update(t, dt) {
      drops.forEach((d, i) => {
        d.y -= d.speed * dt;
        if (d.y < land(d.y, d.x, d.z)) { d.y = top + rnd() * 0.5; d.x = (rnd() - 0.5) * 6.5; }
        lines.setMatrixAt(i, matrix.compose(at.set(d.x, d.y + 0.13, d.z), tilt, one));
      });
      lines.instanceMatrix.needsUpdate = true;
      for (const mesh of splashes) {
        const life = (t * 1.4 + (mesh.userData.phase as number)) % 1;
        if (life < (mesh.userData.last ?? 1)) {
          const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * surface.radius * 0.92;
          mesh.position.set(surface.x + Math.cos(a) * r, surface.y + 0.006, surface.z + Math.sin(a) * r);
        }
        mesh.userData.last = life;
        mesh.scale.setScalar(0.015 + life * 0.11);
        (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - life) * 0.6;
      }
    },
    dispose() {
      geometry.dispose(); material.dispose(); ringGeometry.dispose();
      splashes.forEach(m => (m.material as THREE.Material).dispose());
    },
  };
}

export function clouds(options: { count: number; y: number; z: number; tint: string; dark: boolean }): Layer {
  const group = new THREE.Group(), rnd = random(17), textures = [cloudTexture(1), cloudTexture(2), cloudTexture(3)];
  const materials = textures.map(map => new THREE.SpriteMaterial({ map, color: options.tint, transparent: true, depthWrite: false, opacity: options.dark ? 0.95 : 0.9 }));
  const banks = Array.from({ length: options.count }, (_, c) => {
    const bank = new THREE.Group();
    bank.position.set(-3 + (c / Math.max(1, options.count - 1)) * 6 + (rnd() - 0.5), options.y + rnd() * 0.4, options.z + rnd() * 0.8);
    for (let p = 0; p < 9; p++) {
      const sprite = new THREE.Sprite(materials[p % 3]);
      const s = 0.9 + rnd() * 0.9;
      sprite.scale.set(s * 1.5, s, 1);
      sprite.position.set((rnd() - 0.5) * 1.6, (rnd() - 0.4) * 0.35, (rnd() - 0.5) * 0.5);
      bank.add(sprite);
    }
    group.add(bank);
    return { bank, speed: 0.04 + rnd() * 0.05 };
  });
  return {
    object: group,
    update(_t, dt) { for (const b of banks) { b.bank.position.x += b.speed * dt; if (b.bank.position.x > 4) b.bank.position.x = -4; } },
    dispose() { materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); },
  };
}

/**
 * Four snow crystals, painted into the four quarters of one texture: a stellar dendrite (six arms, each feathered with
 * side branches), a hexagonal plate with ribs, a broad-armed sectored star, and a small six-point star with a bead on
 * each tip. Each is white over a faint blue-grey shadow line, so it still reads against a pale winter sky.
 */
function crystalAtlas() {
  return paint(512, (g, s) => {
    const cell = s / 2, R = cell * 0.4;
    const arms = (cx: number, cy: number, drawArm: (g: CanvasRenderingContext2D) => void) => {
      // A soft blue-grey shadow first (what makes a white flake show on a white sky), then a darker edge, then the
      // white crystal with a little glow of its own.
      for (const [stroke, width, glow, blur] of [
        ["rgba(64,84,124,0.22)", 9, "rgba(52,72,112,0.7)", 14], ["rgba(84,104,146,0.7)", 3.4, "rgba(0,0,0,0)", 0], ["rgba(255,255,255,1)", 1.7, "rgba(255,255,255,0.9)", 6],
      ] as const) {
        g.save(); g.translate(cx, cy);
        g.strokeStyle = stroke; g.fillStyle = stroke; g.lineWidth = width * (s / 512) * 2.2; g.lineCap = "round"; g.lineJoin = "round";
        g.shadowColor = glow; g.shadowBlur = blur;
        for (let k = 0; k < 6; k++) { g.save(); g.rotate((k * Math.PI) / 3); drawArm(g); g.restore(); }
        g.restore();
      }
    };
    const line = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    // Stellar dendrite: a long arm, three pairs of side branches, the longest nearest the middle.
    arms(cell * 0.5, cell * 0.5, g => {
      line(g, 0, 0, 0, -R);
      for (const [at, len] of [[0.32, 0.36], [0.56, 0.3], [0.78, 0.2]]) {
        line(g, 0, -R * at, R * len * 0.82, -R * (at + len * 0.5)); line(g, 0, -R * at, -R * len * 0.82, -R * (at + len * 0.5));
      }
    });
    // Plate star: a solid hexagonal plate in the middle, and six broad arms, each ending in a little fan of three tips.
    // (No rings joining the arms: rings of lines read as a spider's web.)
    arms(cell * 1.5, cell * 0.5, g => {
      const a = Math.PI / 6, c = R * 0.26;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(c * Math.sin(-a), -c * Math.cos(-a)); g.lineTo(c * Math.sin(a), -c * Math.cos(a)); g.closePath(); g.fill(); g.stroke();
      line(g, 0, -c, 0, -R * 0.86);
      for (const side of [-1, 1]) line(g, 0, -R * 0.62, side * R * 0.14, -R * 0.8);
      line(g, 0, -R * 0.86, 0, -R); line(g, 0, -R * 0.86, -R * 0.09, -R * 0.97); line(g, 0, -R * 0.86, R * 0.09, -R * 0.97);
    });
    // Sectored star: each arm a slim kite, with a vein down the middle.
    arms(cell * 0.5, cell * 1.5, g => {
      g.beginPath(); g.moveTo(0, -R * 0.12); g.lineTo(R * 0.17, -R * 0.55); g.lineTo(0, -R); g.lineTo(-R * 0.17, -R * 0.55); g.closePath(); g.stroke();
      line(g, 0, 0, 0, -R * 0.92);
    });
    // Small six-point star with a bead on each tip (reads clearly even when tiny).
    arms(cell * 1.5, cell * 1.5, g => {
      line(g, 0, 0, 0, -R * 0.82);
      line(g, 0, -R * 0.5, R * 0.16, -R * 0.66); line(g, 0, -R * 0.5, -R * 0.16, -R * 0.66);
      g.beginPath(); g.arc(0, -R * 0.9, R * 0.07, 0, Math.PI * 2); g.fill();
    });
  });
}

/**
 * Falling snow as TRUE 3D world-space tumbling crystal meshes (1 GPU InstancedMesh draw call, zero 2D billboarding!).
 * Every snowflake occupies a real 3D position in a 360° cylindrical volume around the scene and genuinely tumbles,
 * tilts, and foreshortens around its own 3D axis as it drifts down — so orbiting or zooming moves naturally around
 * and past the falling snow instead of flat 2D sprites following the camera.
 */
export function snow(options: { count: number; top: number; floor: number; radius?: number }): Layer {
  const { floor } = options, rnd = random(5), top = options.top + 3.2;
  const maxR = options.radius ?? 10.5;
  const count = Math.round(options.count * 1.35 * (top - floor) / Math.max(options.top - floor, 1));

  const offsets = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const axes = new Float32Array(count * 3);
  const scales = new Float32Array(count);

  const axisTmp = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // True 360° 3D volumetric distribution around the whole scene (inner, mid, and far snow layers in real 3D space!)
    const angle = rnd() * Math.PI * 2;
    const band = rnd();
    const r = band < 0.35
      ? 0.65 + Math.sqrt(rnd()) * (maxR * 0.42)
      : band < 0.78
        ? maxR * 0.32 + Math.sqrt(rnd()) * (maxR * 0.48)
        : maxR * 0.65 + rnd() * (maxR * 0.55);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = floor + rnd() * (top - floor);
    offsets.set([x, y, z], i * 3);

    // Physical 3D snowflake crystal diameter (realistic delicate scale; slightly larger far out so distant snow stays visible)
    const size = 0.055 + rnd() * 0.075 + (band > 0.78 ? 0.025 : 0);
    const speed = 0.24 + rnd() * 0.28;
    const spin = (rnd() < 0.5 ? -1 : 1) * (0.65 + rnd() * 1.45);
    const design = size < 0.075 ? 3 : Math.floor(rnd() * 3);
    seeds.set([speed, rnd() * 60, spin, design], i * 4);

    // Random 3D tumble axis so flakes genuinely pitch, roll & yaw in 3D space (never stuck flat to the camera!)
    axisTmp.set(rnd() - 0.5, (rnd() - 0.5) * 0.85, rnd() - 0.5).normalize();
    if (axisTmp.lengthSq() < 0.01) axisTmp.set(1, 0.3, 0.2).normalize();
    axes.set([axisTmp.x, axisTmp.y, axisTmp.z], i * 3);
    scales[i] = size;
  }

  const baseGeo = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = baseGeo.index;
  geometry.attributes.position = baseGeo.attributes.position;
  geometry.attributes.uv = baseGeo.attributes.uv;
  geometry.setAttribute("aOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute("aAxis", new THREE.InstancedBufferAttribute(axes, 3));
  geometry.setAttribute("aScale", new THREE.InstancedBufferAttribute(scales, 1));
  geometry.instanceCount = count;

  const atlas = crystalAtlas();
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, time: { value: 0 }, top: { value: top }, floor: { value: floor } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float time, top, floor;
      attribute vec3 aOffset;
      attribute vec4 aSeed;
      attribute vec3 aAxis;
      attribute float aScale;
      varying vec2 vUv;
      varying float vDesign, vFade, vShade;

      vec3 rotateAxisAngle(vec3 v, vec3 axis, float ang) {
        float c = cos(ang), s = sin(ang);
        return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
      }

      void main() {
        float h = max(top - floor, 1.0);
        vec3 center = aOffset;
        float fallen = mod(center.y - floor - aSeed.x * time, h);
        center.y = floor + fallen;
        // Organic 3D breeze drift in both X and Z
        center.x += sin(time * 0.65 + aSeed.y) * 0.28 + sin(time * 0.27 + aSeed.y * 2.1) * 0.14;
        center.z += cos(time * 0.48 + aSeed.y * 1.5) * 0.22 + cos(time * 0.23 + aSeed.y * 1.9) * 0.12;

        // Genuine 3D tumbling crystal orientation in world space (pitch + roll + yaw, zero camera billboarding!)
        float ang = time * aSeed.z + aSeed.y;
        vec3 localPos = position * aScale;
        // Initial random tilt so flakes start at diverse 3D angles even at t = 0
        vec3 tilted = rotateAxisAngle(localPos, normalize(vec3(aAxis.y, -aAxis.x, 0.35)), aSeed.y * 0.37 + sin(time * 1.15 + aSeed.y) * 0.55);
        vec3 spun = rotateAxisAngle(tilted, aAxis, ang);

        // Compute rotated 3D normal for gentle soft moonlight sheen across tumbling facets
        vec3 nrm = rotateAxisAngle(rotateAxisAngle(vec3(0.0, 0.0, 1.0), normalize(vec3(aAxis.y, -aAxis.x, 0.35)), aSeed.y * 0.37 + sin(time * 1.15 + aSeed.y) * 0.55), aAxis, ang);
        vShade = 0.84 + 0.16 * abs(dot(normalize(nrm), normalize(vec3(0.3, 0.85, 0.45))));

        vec4 mv = modelViewMatrix * vec4(center + spun, 1.0);
        gl_Position = projectionMatrix * mv;

        float depth = max(-mv.z, 0.05);
        float k = fallen / h;
        // Smooth top spawn fade, gentle ground dissolve, soft near-lens fade (no giant camera-slap!), and far distance haze
        float heightFade = smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.90, k);
        float nearFade = smoothstep(0.75, 2.0, depth);
        float farFade = 1.0 - smoothstep(14.0, 26.0, depth);
        vFade = heightFade * nearFade * farFade;
        vUv = uv;
        vDesign = aSeed.w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      varying vec2 vUv;
      varying float vDesign, vFade, vShade;
      void main() {
        float d = floor(vDesign + 0.5);
        vec2 cell = vec2(mod(d, 2.0), 1.0 - floor(d / 2.0)) * 0.5;
        vec4 t = texture2D(map, cell + vec2(0.014) + vUv * 0.472);
        float radMask = 1.0 - smoothstep(0.37, 0.49, length(vUv - 0.5));
        float crystalAlpha = smoothstep(0.22, 0.58, t.a) * radMask;
        float a = crystalAlpha * vFade;
        if (a < 0.02) discard;
        gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * vShade, a);
      }`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  mesh.userData.noInk = true;

  return {
    object: mesh,
    update(t) { material.uniforms.time.value = t; },
    dispose() { baseGeo.dispose(); geometry.dispose(); material.dispose(); atlas.dispose(); },
  };
}

export function mist(options: { floor: number; tint: string }): Layer {
  // Volumetric layered ground mist & soft background vapor curtains (custom GLSL FBM shader):
  // - Floats smoothly parallel to the floor with soft grazing-angle fade so NO vertical billboard quad ever slices
  //   a sharp horizontal line across wood floors, grass, or water.
  // - Keeps a clean radial breathing halo around the hero bouquet & characters so blooms and companions stay crisp
  //   and never wash out into milky white fog.
  const group = new THREE.Group();
  const baseColor = new THREE.Color(options.tint);
  const layers: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; geo: THREE.BufferGeometry }[] = [];

  const groundVert = /* glsl */`
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const groundFrag = /* glsl */`
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uSeed;
    uniform float uInnerClear;
    uniform float uOuterClear;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.04 + vec2(13.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 centered = (vUv - 0.5) * 2.0;
      float r = length(centered);
      // Soft radial outer feather so rectangle edges are 100% invisible
      float outerFade = 1.0 - smoothstep(0.45, 0.98, r);
      // Center clearing halo around the bouquet & companions so mist curls around them instead of washing them out
      float centerHalo = mix(0.18, 1.0, smoothstep(uInnerClear, uOuterClear, r));
      // Subtle bias so mist is richer behind the subject (vUv.y < 0.5 in rotated plane = -Z background)
      float backBias = mix(1.18, 0.52, smoothstep(0.22, 0.86, vUv.y));

      // Two counter-drifting silky curl octaves
      vec2 flow1 = centered * 2.35 + vec2(uTime * 0.055 + uSeed * 3.1, -uTime * 0.022 + uSeed * 1.7);
      vec2 warp = vec2(fbm(flow1 + vec2(2.4, 5.1)), fbm(flow1 + vec2(7.3, 1.9))) - 0.5;
      float wisps = fbm(centered * 2.75 + warp * 0.95 + vec2(uTime * 0.042, uSeed * 5.0));
      float cloud = smoothstep(0.32, 0.78, wisps);

      // Grazing-angle fade prevents seeing a flat horizontal sheet edge at low camera elevations
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float grazing = smoothstep(0.05, 0.32, abs(dot(normalize(vWorldNormal), viewDir)));

      float alpha = cloud * outerFade * centerHalo * backBias * grazing * uOpacity;
      if (alpha < 0.004) discard;
      // Gentle luminous highlight on thicker vapor crests
      vec3 col = mix(uColor * 0.94, uColor * 1.04, cloud);
      gl_FragColor = vec4(col, alpha);
    }
  `;

  // 3 undulating low-lying silky mist blankets hugging the ground around & behind the subject
  const sheetSpecs = [
    { y: 0.07, w: 12.5, d: 11.0, z: -0.9, op: 0.22, inner: 0.16, outer: 0.44, seed: 1.1 },
    { y: 0.24, w: 13.5, d: 11.5, z: -1.4, op: 0.17, inner: 0.24, outer: 0.56, seed: 2.7 },
    { y: 0.46, w: 14.5, d: 12.0, z: -2.0, op: 0.12, inner: 0.30, outer: 0.64, seed: 4.3 },
  ];
  for (const s of sheetSpecs) {
    const geo = new THREE.PlaneGeometry(s.w, s.d, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: groundVert,
      fragmentShader: groundFrag,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: baseColor.clone() },
        uOpacity: { value: s.op },
        uSeed: { value: s.seed },
        uInnerClear: { value: s.inner },
        uOuterClear: { value: s.outer },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, options.floor + s.y, s.z);
    mesh.renderOrder = 2;
    mesh.userData.noAO = true;
    mesh.userData.noInk = true;
    group.add(mesh);
    layers.push({ mesh, mat, geo });
  }

  // Soft curved atmospheric background vapor curtain far behind the hero flowers (NEVER intersects floor!)
  const curtainFrag = /* glsl */`
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.02 + vec2(9.1, 4.3); a *= 0.5; }
      return v;
    }
    void main() {
      // Smooth fade at bottom edge (above floor), top edge, and left/right wings
      float vFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
      float hFade = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
      vec2 p = vec2(vUv.x * 4.2 - uTime * 0.035, vUv.y * 2.2 - uTime * 0.015);
      float n = fbm(p + vec2(fbm(p * 1.4 + 3.0) * 0.45, 0.0));
      float wisp = smoothstep(0.36, 0.80, n);
      float alpha = wisp * vFade * hFade * uOpacity;
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(uColor, alpha);
    }
  `;
  const bgGeo = new THREE.PlaneGeometry(11.5, 2.4, 1, 1);
  const bgMat = new THREE.ShaderMaterial({
    vertexShader: groundVert,
    fragmentShader: curtainFrag,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: baseColor.clone() },
      uOpacity: { value: 0.22 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bgMesh = new THREE.Mesh(bgGeo, bgMat);
  bgMesh.position.set(0, options.floor + 1.24, -2.85);
  bgMesh.renderOrder = 1;
  bgMesh.userData.noAO = true;
  bgMesh.userData.noInk = true;
  group.add(bgMesh);
  layers.push({ mesh: bgMesh, mat: bgMat, geo: bgGeo });

  return {
    object: group,
    update(t) {
      for (const l of layers) l.mat.uniforms.uTime.value = t;
    },
    dispose() {
      for (const l of layers) { l.geo.dispose(); l.mat.dispose(); }
    },
  };
}

/** Points of light that twinkle out of step with each other, gathered around the subject. */
export function shimmer(options: { count: number; center: THREE.Vector3; spread: THREE.Vector3; color: string }): Layer {
  const group = new THREE.Group(), rnd = random(77), sprite = starSprite();
  const sets = [0, 1, 2].map(k => {
    const n = Math.ceil(options.count / 3), positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) positions.set([
      options.center.x + (rnd() - 0.5) * options.spread.x, options.center.y + (rnd() - 0.5) * options.spread.y, options.center.z + (rnd() - 0.5) * options.spread.z,
    ], i * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ map: sprite, color: options.color, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geometry, material);
    group.add(points);
    return { points, material, geometry, phase: k * 2.1 };
  });
  return {
    object: group,
    update(t) {
      for (const s of sets) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * 1.8 + s.phase)), 3);
        s.material.opacity = 0.15 + 0.85 * pulse;
        s.material.size = 0.06 + 0.1 * pulse;
        s.points.rotation.y = Math.sin(t * 0.1 + s.phase) * 0.05;
      }
    },
    dispose() { sets.forEach(s => { s.geometry.dispose(); s.material.dispose(); }); sprite.dispose(); },
  };
}

/** A night sky behind the scene: a glowing moon and a field of slowly twinkling stars. */
export function starrySky(options: { count: number; y: number }): Layer {
  const group = new THREE.Group(), rnd = random(12), sprite = starSprite();
  const positions = new Float32Array(options.count * 3);
  for (let i = 0; i < options.count; i++) positions.set([(rnd() - 0.5) * 16, -1.5 + rnd() * 6, -6 - rnd() * 2], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ map: sprite, color: "#eaf0ff", size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  group.add(new THREE.Points(geometry, material));
  const moonMap = softDisc("rgba(255,250,235,1)", "rgba(255,250,235,0)");
  const glow = new THREE.SpriteMaterial({ map: moonMap, color: "#fff6dc", transparent: true, depthWrite: false, opacity: 0.55, blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(glow); halo.scale.setScalar(2.2); halo.position.set(2.8, 3.1, -6.5);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 48), new THREE.MeshBasicMaterial({ color: "#fff8e6" }));
  disc.position.set(2.8, 3.1, -6.4);
  group.add(halo, disc);
  group.position.y = options.y; // centered on where the camera is looking, so the sky is always in view
  return {
    object: group,
    update(t) { material.opacity = 0.75 + 0.25 * Math.sin(t * 0.9); },
    dispose() { geometry.dispose(); material.dispose(); sprite.dispose(); moonMap.dispose(); glow.dispose(); disc.geometry.dispose(); (disc.material as THREE.Material).dispose(); },
  };
}
