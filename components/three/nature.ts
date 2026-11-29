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
 * Falling snow, as real flakes: crystals that tumble as they fall, in three depths. Far away a haze of tiny flakes,
 * in the middle the crystals themselves, and a few big ones drifting right past the camera, soft and out of focus
 * (the camera is focused on the gift). (No flakes flash or glint: with a few hundred of them, even brief glints
 * read as flickering.) All of it moves on the
 * graphics card, from the clock: nothing is touched per frame but one number.
 */
export function snow(options: { count: number; top: number; floor: number }): Layer {
  // Flakes are born well above the picture: `top` is in view for the far ones, but a flake near the camera at that
  // height would be seen appearing out of thin air. More flakes for the taller column, so as many are in view.
  const { floor } = options, rnd = random(5), top = options.top + 2.5;
  const count = Math.round(options.count * (top - floor) / Math.max(options.top - floor, 1));
  const near = Math.max(6, Math.round(count * 0.05)), far = Math.round(count * 0.4), mid = count - near - far;
  const positions = new Float32Array(count * 3), seeds = new Float32Array(count * 4), sizes = new Float32Array(count);
  let i = 0;
  const flake = (x: number, z: number, size: number, speed: number) => {
    positions.set([x, floor + rnd() * (top - floor), z], i * 3);
    // speed, phase, spin (either way), design (the small star is for the far haze)
    const design = size < 0.08 ? 3 : Math.floor(rnd() * 3);
    seeds.set([speed, rnd() * 50, (rnd() - 0.5) * 1.6, design], i * 4);
    sizes[i++] = size;
  };
  for (let k = 0; k < far; k++) flake((rnd() - 0.5) * 8, -2.6 + rnd() * 2, 0.05 + rnd() * 0.03, 0.18 + rnd() * 0.12);
  for (let k = 0; k < mid; k++) flake((rnd() - 0.5) * 6.5, -0.8 + rnd() * 2.8, 0.17 + rnd() * 0.13, 0.26 + rnd() * 0.2);
  for (let k = 0; k < near; k++) flake((rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 1.5), 2.2 + rnd() * 1.6, 0.45 + rnd() * 0.3, 0.42 + rnd() * 0.2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const atlas = crystalAtlas();
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, time: { value: 0 }, top: { value: top }, floor: { value: floor }, scale: { value: 400 }, focus: { value: 8 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform float time, top, floor, scale, focus;
      attribute vec4 seed; attribute float size;
      varying float vSpin, vDesign, vBlur, vFade;
      void main() {
        float h = top - floor;
        vec3 p = position;
        float fallen = mod(p.y - floor - seed.x * time, h);
        p.y = floor + fallen;
        // Flakes don't fall straight: each sways on two slow waves of its own and drifts a little in depth.
        p.x += sin(time * 0.7 + seed.y) * 0.2 + sin(time * 0.29 + seed.y * 2.3) * 0.12;
        p.z += cos(time * 0.43 + seed.y * 1.7) * 0.1;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = max(-mv.z, 0.1);
        // A flake drawn smaller than a few pixels flashes on and off as it slides between pixels: it's drawn no
        // smaller than that, and fainter by as much, so it gives the same light without the flicker.
        float px = size * scale / depth;
        gl_PointSize = max(px, 3.0);
        vFade = clamp(px / 3.0, 0.0, 1.0);
        vFade *= vFade;
        vSpin = time * seed.z + seed.y;
        vDesign = seed.w;
        // Nearer than the gift by a good way: out of focus.
        vBlur = clamp((focus * 0.72 - depth) / (focus * 0.3), 0.0, 1.0);
        float k = fallen / h;
        vFade *= smoothstep(0.0, 0.05, k) * smoothstep(1.0, 0.92, k);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      varying float vSpin, vDesign, vBlur, vFade;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float s = sin(vSpin), co = cos(vSpin);
        vec2 r = vec2(co * c.x - s * c.y, s * c.x + co * c.y);
        if (dot(r, r) > 0.25) discard;
        vec2 cell = vec2(mod(vDesign, 2.0), 1.0 - floor(vDesign / 2.0)) * 0.5;
        vec4 t = texture2D(map, cell + (r + 0.5) * 0.5, vBlur * 4.0);
        // Out of focus, a flake becomes a soft round blur of light, its shape lost.
        float disc = smoothstep(0.5, 0.05, length(c));
        float a = mix(t.a, disc * 0.62, vBlur);
        vec3 col = mix(t.rgb, vec3(0.96, 0.98, 1.0), vBlur) * 0.95;
        gl_FragColor = vec4(col, a * vFade);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.noAO = true;
  const buffer = new THREE.Vector2();
  // Point sizes are in pixels: they follow the drawing size, and the focus follows the camera.
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(buffer);
    material.uniforms.scale.value = buffer.y * 0.5;
    material.uniforms.focus.value = camera.position.length();
  };
  return {
    object: points,
    update(t) { material.uniforms.time.value = t; },
    dispose() { geometry.dispose(); material.dispose(); atlas.dispose(); },
  };
}

export function mist(options: { floor: number; tint: string }): Layer {
  const group = new THREE.Group(), rnd = random(41), map = cloudTexture(9);
  const material = new THREE.SpriteMaterial({ map, color: options.tint, transparent: true, opacity: 0.45, depthWrite: false });
  const wisps = Array.from({ length: 10 }, () => {
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(3 + rnd() * 2, 0.9 + rnd() * 0.5, 1);
    sprite.position.set((rnd() - 0.5) * 6, options.floor + 0.15 + rnd() * 0.5, -1.2 + rnd() * 2.4);
    group.add(sprite);
    return { sprite, speed: 0.05 + rnd() * 0.06 };
  });
  return {
    object: group,
    update(_t, dt) { for (const w of wisps) { w.sprite.position.x += w.speed * dt; if (w.sprite.position.x > 3.6) w.sprite.position.x = -3.6; } },
    dispose() { material.dispose(); map.dispose(); },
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
