// Water that behaves like water: a live planar reflection, bent by ripples, mirror-like at grazing
// angles (Fresnel), deep in the middle and shallow at the shore, with sun glints. Also lily pads.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { paint, random } from "./flora";

const WaterShader = {
  name: "AphroditeWater",
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    tNormal: { value: null }, time: { value: 0 }, radius: { value: 1.5 },
    deep: { value: new THREE.Color("#0e2b45") }, shallow: { value: new THREE.Color("#2f6b80") },
    sunDir: { value: new THREE.Vector3(0.45, 0.6, -0.65).normalize() }, sunColor: { value: new THREE.Color("#fff3dc") },
    rippleStrength: { value: 1 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv; varying vec3 vWorld; varying vec2 vLocal;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vLocal = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tNormal;
    uniform vec3 deep, shallow, sunDir, sunColor;
    uniform float time, radius, rippleStrength;
    varying vec4 vUv; varying vec3 vWorld; varying vec2 vLocal;
    void main() {
      // Sample ripples in pond-local coordinates so waves stay 100% anchored to the water instead of sliding with camera orbit.
      vec2 p = vLocal;
      vec3 n1 = texture2D(tNormal, p * 0.45 + vec2(time * 0.021, time * 0.014)).xyz * 2.0 - 1.0;
      vec3 n2 = texture2D(tNormal, p * 1.1 - vec2(time * 0.017, -time * 0.023)).xyz * 2.0 - 1.0;
      vec2 ripple = (n1.xy + n2.xy * 0.6) * rippleStrength;
      vec3 N = normalize(vec3(ripple.x * 0.12, 1.0, ripple.y * 0.12));
      vec3 V = normalize(cameraPosition - vWorld);
      float fresnel = 0.03 + 0.97 * pow(clamp(1.0 - max(dot(V, N), 0.0), 1e-4, 1.0), 5.0);
      vec2 reflUv = clamp((vUv.xy / max(vUv.w, 1e-4)) + ripple * 0.032, 0.002, 0.998);
      vec3 reflection = texture2D(tDiffuse, reflUv).rgb;
      float shore = smoothstep(radius * 0.55, radius, length(vLocal));
      vec3 body = mix(deep, shallow, shore * 0.8);
      vec3 col = mix(body, reflection, clamp(fresnel * 0.9 + 0.32, 0.0, 0.92));
      vec3 H = normalize(V + normalize(sunDir));
      col += sunColor * pow(clamp(dot(N, H), 1e-4, 1.0), 380.0) * 2.4;
      // A thin bright line where water meets stone.
      col += vec3(0.85, 0.92, 1.0) * smoothstep(radius * 0.94, radius * 0.995, length(vLocal)) * 0.12;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** A reflective water surface with the given outline (in the XZ plane, local to its parent). */
export function waterSurface(outline: THREE.Vector2[], options: { normalMap: THREE.Texture; resolution: number; radius: number; night: boolean }) {
  // The shape lives in the XY plane; the mesh is laid flat. Shape y = -z so the outline matches the ground.
  const shape = new THREE.Shape(outline.map(v => new THREE.Vector2(v.x, -v.y)));
  const mirror = new Reflector(new THREE.ShapeGeometry(shape, 24), {
    textureWidth: options.resolution, textureHeight: options.resolution, clipBias: 0.003, multisample: 0, shader: WaterShader,
  });
  mirror.rotation.x = -Math.PI / 2;
  const uniforms = (mirror.material as THREE.ShaderMaterial).uniforms;
  uniforms.tNormal.value = options.normalMap;
  uniforms.radius.value = options.radius;
  if (options.night) { uniforms.deep.value.set("#050c1c"); uniforms.shallow.value.set("#14304a"); uniforms.sunColor.value.set("#e8eeff"); }
  return {
    mesh: mirror,
    setSun(direction: THREE.Vector3, color: THREE.Color) { uniforms.sunDir.value.copy(direction); uniforms.sunColor.value.copy(color); },
    setRipple(strength: number) { uniforms.rippleStrength.value = strength; },
    update(t: number) { uniforms.time.value = t; },
    dispose() { mirror.dispose(); },
  };
}

/** A natural, uneven shoreline: a circle nudged by a few slow waves. */
export function shoreline(radius: number, seed: number, points = 96) {
  const rnd = random(seed), a = rnd() * 6, b = rnd() * 6, c = rnd() * 6;
  return Array.from({ length: points }, (_, i) => {
    const t = (i / points) * Math.PI * 2;
    const r = radius * (1 + 0.07 * Math.sin(3 * t + a) + 0.045 * Math.sin(5 * t + b) + 0.02 * Math.sin(9 * t + c));
    return new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * r);
  });
}

/** A lily pad: a narrow notch, a gently raised, wavy rim and a slight dip at the stem. */
export function lilyPadGeometry() {
  const segments = 64, rings = 8, notch = 0.07, pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i <= segments; i++) {
      const t = notch + ((Math.PI * 2 - notch * 2) * i) / segments;
      const x = Math.cos(t) * r, z = Math.sin(t) * r;
      const y = 0.07 * THREE.MathUtils.smoothstep(r, 0.8, 1) + 0.018 * Math.sin(t * 7) * r * r - 0.012 * (1 - r);
      pos.push(x, y, z); uv.push(x * 0.5 + 0.5, z * 0.5 + 0.5);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, b = a + 1, c = a + segments + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Glossy green with fine veins, a lighter midrib and a warm reddish rim, as real pads have. */
export function lilyPadSurface() {
  const rnd = random(29);
  return paint(512, (g, s) => {
    const c = s / 2;
    const body = g.createRadialGradient(c, c, 0, c, c, c);
    body.addColorStop(0, "#5f8d3c"); body.addColorStop(0.7, "#3f6d2e"); body.addColorStop(0.93, "#3a5e2a"); body.addColorStop(1, "#8a4a3a");
    g.fillStyle = body; g.fillRect(0, 0, s, s);
    for (let a = 0; a < 44; a++) {
      const angle = (a / 44) * Math.PI * 2, wobble = (rnd() - 0.5) * 0.06;
      g.strokeStyle = `rgba(170,200,120,${0.18 + rnd() * 0.15})`; g.lineWidth = a % 4 === 0 ? 2.2 : 1;
      g.beginPath(); g.moveTo(c, c);
      g.quadraticCurveTo(c + Math.cos(angle + wobble) * c * 0.5, c + Math.sin(angle + wobble) * c * 0.5, c + Math.cos(angle) * c * 0.98, c + Math.sin(angle) * c * 0.98);
      g.stroke();
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > 0.55 ? "#c8e09a14" : "#1a2a0f18"; g.beginPath(); g.arc(rnd() * s, rnd() * s, 1 + rnd() * 2.5, 0, Math.PI * 2); g.fill(); }
  });
}

/** Beads of water resting on pads: tiny, clear and sparkling. One instanced draw. */
export function droplets(spots: { x: number; y: number; z: number; r: number }[], seed: number) {
  const rnd = random(seed), per = 4, mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.45, envMapIntensity: 2.5 }),
    spots.length * per,
  );
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3();
  spots.forEach((spot, k) => {
    for (let i = 0; i < per; i++) {
      const a = rnd() * Math.PI * 2, d = rnd() * spot.r * 0.7, size = 0.008 + rnd() * 0.016;
      mesh.setMatrixAt(k * per + i, m.compose(at.set(spot.x + Math.cos(a) * d, spot.y + size * 0.4, spot.z + Math.sin(a) * d), q, scale.set(size, size * 0.6, size)));
    }
  });
  return mesh;
}
