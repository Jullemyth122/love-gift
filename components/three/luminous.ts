// Luminous fine-art botanical aesthetics (non-Christmas):
//  · crystaldew: open radiant crystal-dew peony/bloom with TRUE transparent refractive glass water bubbles,
//    electric sapphire-blue rim light, warm pearlescent inner heart & crisp 4-point diamond star glint (Reference Image 1).
//  · prism: dramatic macro Oriental lily/bloom with full-spectrum chromatic dispersion ribbons along curled petal margins,
//    glowing chartreuse throat & ultra-fine gossamer spectral aura threads on pitch-black void (Reference Image 2).
//  · biolum: rich high-contrast electric royal-violet Spider Lilies / glowing blooms with luminous crescent stamens
//    & translucent glowing magenta-violet stems in a cinematic diagonal portrait (Reference Image 3).
//  · Interactive mouse responsiveness: blooms gently follow the cursor, shifting prism dispersion & crystal dew glints!
import * as THREE from "three";
import { type FlowerSpec, type Tone } from "@/lib/flower-spec";
import { auroraPaletteFor } from "./aurora";
import { paint, random, softDisc } from "./flora";
import { formScale, headScale, headVariants, HERO_ROSE, stemWeight } from "./heads";
import { flower, neckOf, picker, stemLeaf, taperedTube, type Arrangement, type Kit } from "./arrangements";
import { dandelionLeafGeometry } from "./dandelion";

/** Crisp 4-point diamond star sparkle sprite (like a specular lens glint on wet crystal dew). */
function starSparkleSprite() {
  return paint(128, (g, s) => {
    const c = s / 2;
    const glow = g.createRadialGradient(c, c, 0, c, c, c * 0.42);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.32, "rgba(220,242,255,0.68)");
    glow.addColorStop(1, "rgba(180,225,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, s, s);

    // Four needle-sharp diamond rays
    g.fillStyle = "#ffffff";
    for (let k = 0; k < 2; k++) {
      g.save();
      g.translate(c, c);
      g.rotate((k * Math.PI) / 2);
      g.beginPath();
      g.moveTo(0, -c * 0.96);
      g.quadraticCurveTo(c * 0.032, -c * 0.032, c * 0.095, 0);
      g.quadraticCurveTo(c * 0.032, c * 0.032, 0, c * 0.96);
      g.quadraticCurveTo(-c * 0.032, c * 0.032, -c * 0.095, 0);
      g.quadraticCurveTo(-c * 0.032, -c * 0.032, 0, -c * 0.96);
      g.closePath();
      g.fill();
      g.restore();
    }
    // Delicate diagonal micro-rays
    g.fillStyle = "rgba(225,244,255,0.72)";
    for (let k = 0; k < 2; k++) {
      g.save();
      g.translate(c, c);
      g.rotate(Math.PI / 4 + (k * Math.PI) / 2);
      g.beginPath();
      g.moveTo(0, -c * 0.44);
      g.lineTo(c * 0.028, 0);
      g.lineTo(0, c * 0.44);
      g.lineTo(-c * 0.028, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
  });
}

/**
 * Physically grounded refractive micro-dewdrop shader (water IOR = 1.333):
 *  · Crystal-clear transmissive interior showing inverted refracted petal & sky caustics (NEVER milky cartoon soap bubbles!)
 *  · True Schlick Fresnel reflection catching the live sky / aurora / key-light palette
 *  · Focused bottom internal caustic crescent + razor-sharp dual pinpoint specular catchlights
 */
function createCrystalDewMaterial(spec: FlowerSpec, tone: Tone): THREE.ShaderMaterial {
  const isAurora = spec.effects.includes("aurora");
  const isNight = spec.sky === "night" || spec.setting === "portrait";
  const isSunset = spec.sky === "sunset" || spec.sky === "dawn";
  const aurPal = isAurora ? auroraPaletteFor(spec) : null;

  const skyTop = isAurora
    ? aurPal!.mid.clone().lerp(new THREE.Color("#0d2238"), 0.35)
    : isNight
      ? new THREE.Color("#2a58b8")
      : isSunset
        ? new THREE.Color("#ff9d78")
        : new THREE.Color("#8ec4ff");
  const skyHorizon = isAurora
    ? aurPal!.bottom.clone().lerp(aurPal!.mid, 0.55)
    : isNight
      ? new THREE.Color("#68a8ff")
      : isSunset
        ? new THREE.Color("#ffd4a8")
        : new THREE.Color("#e8f4ff");
  const petalCol = new THREE.Color(tone.body);

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: skyTop },
      uSkyHorizon: { value: skyHorizon },
      uPetalCol: { value: petalCol },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormalW;
      varying vec3 vViewW;
      void main() {
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          mat3 nm = mat3(modelMatrix) * mat3(instanceMatrix);
        #else
          vec4 wp = modelMatrix * vec4(position, 1.0);
          mat3 nm = mat3(modelMatrix);
        #endif
        vNormalW = normalize(nm * normal);
        vViewW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform float uTime;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uPetalCol;
      varying vec3 vNormalW;
      varying vec3 vViewW;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewW);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        // Physical Schlick Fresnel for pure water (F0 = 0.02) — clear center, crisp reflective rim!
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 3.8);

        // Real reflection + Snell refraction vectors (air -> water IOR 1.333)
        vec3 R = reflect(-V, N);
        vec3 T = refract(-V, N, 1.0 / 1.333);
        float reflUp = smoothstep(-0.15, 0.72, R.y);
        vec3 envRefl = mix(uSkyHorizon, uSkyTop, reflUp);
        // Inverted internal refraction of the petal + focused bottom lens caustic opposite the overhead light!
        float caustic = pow(clamp(dot(-T, normalize(vec3(-0.25, 0.88, 0.35))), 0.0, 1.0), 4.5) * (0.35 + 0.65 * (1.0 - ndv));
        vec3 refractCol = mix(uPetalCol * 0.75, uSkyHorizon * 1.15, 0.45) * (0.38 + caustic * 1.45);

        // Two razor-sharp pinpoint specular glints (never fuzzy white soap blobs!)
        vec3 L1 = normalize(vec3(-0.48, 0.78, 0.40));
        vec3 L2 = normalize(vec3(0.46, 0.56, 0.68));
        float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 220.0);
        float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 72.0);
        vec3 glint = vec3(1.55, 1.60, 1.72) * (spec1 * 1.85 + spec2 * 0.55);

        // Subtle dark internal-refraction edge shadow gives micro water beads real 3D optical weight
        float rimDepth = smoothstep(0.18, 0.52, ndv);
        vec3 col = mix(refractCol * (0.55 + 0.45 * rimDepth), envRefl * 1.25, fresnel) + glint;
        float alpha = clamp(0.08 + fresnel * 0.76 + caustic * 0.32 + spec1 * 0.95 + spec2 * 0.40, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/** Vivid luminous hue derived from a flower's tone (so purple spider lilies glow electric violet, red roses glow ruby, etc.). */
export function luminousHueFor(tone: Tone, fallback = "#8a56ff"): THREE.Color {
  const c = new THREE.Color(tone.body);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.s < 0.14) return new THREE.Color(fallback);
  c.setHSL(hsl.h, Math.min(1, Math.max(0.84, hsl.s * 1.3)), Math.min(0.62, Math.max(0.48, hsl.l * 1.05)));
  return c;
}

/**
 * Decorates ANY flower bloom (in portrait, bouquet, vase, meadow, pond, or lantern hillside) with bespoke 3D luminous artistry:
 *  · crystaldew: glistening transparent glass crystal dew bubble cluster, warm pearl-lilac heart radiance & crisp 4-point star glint!
 *  · prism: ultra-fine hair-thin gossamer spectral light wisps & glowing chartreuse-gold throat!
 *  · biolum: electric glowing neon stamens/anthers & subtle deep-violet aura halo!
 */
export function decorateLuminousBloom(
  bloom: THREE.Object3D,
  spec: FlowerSpec,
  tone: Tone,
  seed: number,
  opts?: { compact?: boolean },
): ((t: number) => void) | null {
  const hasCrystal = spec.effects.includes("crystaldew");
  const hasPrism = spec.effects.includes("prism");
  const hasBiolum = spec.effects.includes("biolum");
  if (!hasCrystal && !hasPrism && !hasBiolum) return null;

  const rnd = random(seed);
  const compact = Boolean(opts?.compact);
  const animators: ((t: number) => void)[] = [];

  // 1. CRYSTAL DEW MICRO-DROPLETS ANCHORED DIRECTLY ON REAL PETAL SURFACES & DELICATE STAR GLINT
  if (hasCrystal) {
    // Hide yellow peony stamen hair inside crystal-dew heart so ONLY pure glowing micro-dewdrops & translucent petals show!
    bloom.traverse((o) => {
      const part = o.userData.headPart as string | undefined;
      if (part === "stamen" || part === "anther") o.visible = false;
    });

    // Sample actual upward-facing petal triangles in bloom-local space so every single droplet clings
    // flush onto a real petal (NEVER floating like giant soap bubbles in empty air above a lily!).
    bloom.updateMatrixWorld(true);
    const toBloom = new THREE.Matrix4().copy(bloom.matrixWorld).invert();
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    const vn = new THREE.Vector3(), vat = new THREE.Vector3(), tmp = new THREE.Vector3();
    const petalSpots: { pos: THREE.Vector3; normal: THREE.Vector3 }[] = [];
    bloom.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!mesh.isMesh || !(firstMat as THREE.Material | undefined)?.userData?.petal) return;
      const gPos = mesh.geometry.attributes.position, index = mesh.geometry.index;
      const tris = Math.floor((index ? index.count : gPos.count) / 3);
      if (tris <= 0) return;
      for (let k = 0; k < 44; k++) {
        const tri = Math.floor(rnd() * tris) * 3;
        const [i0, i1, i2] = index ? [index.getX(tri), index.getX(tri + 1), index.getX(tri + 2)] : [tri, tri + 1, tri + 2];
        va.fromBufferAttribute(gPos, i0).applyMatrix4(mesh.matrixWorld);
        vb.fromBufferAttribute(gPos, i1).applyMatrix4(mesh.matrixWorld);
        vc.fromBufferAttribute(gPos, i2).applyMatrix4(mesh.matrixWorld);
        vn.subVectors(vc, vb).cross(tmp.subVectors(va, vb)).normalize();
        if (vn.y < 0) vn.negate();
        if (vn.y < 0.38) continue;
        const u = rnd(), v = rnd() * (1 - u);
        vat.copy(va).multiplyScalar(u).addScaledVector(vb, v).addScaledVector(vc, 1 - u - v);
        // Convert spot & surface normal back into bloom-local coordinates
        vat.applyMatrix4(toBloom);
        const locN = vn.clone().transformDirection(toBloom).normalize();
        petalSpots.push({ pos: vat.clone(), normal: locN });
      }
    });

    const dropCount = compact ? 16 : 32;
    const dropGeo = new THREE.SphereGeometry(1, 14, 10);
    const dropMat = createCrystalDewMaterial(spec, tone);
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    drops.userData.noAO = true;
    drops.userData.noFrame = true;
    drops.renderOrder = 4;

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    const upAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < dropCount; i++) {
      if (petalSpots.length > 0) {
        const spot = petalSpots[Math.floor(rnd() * petalSpots.length)];
        // Delicate jewel-like micro-droplets clinging with real surface tension (60% smaller than the old giant spheres!)
        const distFromCenter = Math.hypot(spot.pos.x, spot.pos.z);
        const nearCore = distFromCenter < 0.22;
        const r = nearCore ? (0.011 + Math.pow(rnd(), 1.4) * 0.015) : (0.008 + Math.pow(rnd(), 1.5) * 0.011);
        pos.copy(spot.pos).addScaledVector(spot.normal, r * 0.36);
        q.setFromUnitVectors(upAxis, spot.normal);
        sc.set(r, r * (0.68 + rnd() * 0.14), r);
      } else {
        const a = i * 2.39996 + rnd() * 0.35;
        const rad = 0.02 + Math.pow(rnd(), 0.85) * 0.18;
        const r = 0.010 + Math.pow(rnd(), 1.35) * 0.012;
        pos.set(Math.cos(a) * rad, 0.12 + rnd() * 0.12, Math.sin(a) * rad);
        q.identity();
        sc.set(r, r * 0.75, r);
      }
      m.compose(pos, q, sc);
      drops.setMatrixAt(i, m);
    }
    drops.instanceMatrix.needsUpdate = true;
    bloom.add(drops);

    // Soft refined inner heart radiance (kept delicate so petals & micro-dewdrops stay crisp, never blown-out glare!)
    const coreTex = softDisc("rgba(255,244,255,0.92)", "rgba(210,188,255,0)");
    const coreMat = new THREE.SpriteMaterial({
      map: coreTex,
      color: new THREE.Color("#f4ecff").multiplyScalar(1.08),
      transparent: true,
      opacity: compact ? 0.18 : 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    coreMat.userData.own = true;
    const coreSprite = new THREE.Sprite(coreMat);
    coreSprite.position.set(0, 0.22, 0.02);
    coreSprite.scale.setScalar(compact ? 0.22 : 0.34);
    coreSprite.userData.noAO = true;
    coreSprite.userData.noFrame = true;
    coreSprite.renderOrder = 3;
    bloom.add(coreSprite);

    // Subtle needle-sharp 4-point diamond star glints catching specular droplets (refined, never oversized!)
    const starTex = starSparkleSprite();
    const starCount = compact ? 1 : 3;
    const stars: { sprite: THREE.Sprite; base: number; phase: number; speed: number }[] = [];
    const starSpots: [number, number, number, number][] = [
      [0.04, 0.24, 0.08, 0.10],
      [-0.22, 0.14, 0.14, 0.085],
      [0.18, 0.20, -0.02, 0.07],
    ];
    for (let i = 0; i < starCount; i++) {
      const [sx, sy, sz, ss] = starSpots[i];
      const sm = new THREE.SpriteMaterial({
        map: starTex,
        color: new THREE.Color("#f0f8ff").multiplyScalar(1.35),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      sm.userData.own = i === 0;
      const sp = new THREE.Sprite(sm);
      sp.position.set(sx, sy, sz);
      sp.scale.setScalar(ss);
      sp.userData.noAO = true;
      sp.userData.noFrame = true;
      sp.renderOrder = 5;
      bloom.add(sp);
      stars.push({ sprite: sp, base: ss, phase: rnd() * Math.PI * 2, speed: 1.9 + rnd() * 1.2 });
    }
    animators.push((t) => {
      dropMat.uniforms.uTime.value = t;
      const pulse = 0.94 + 0.06 * Math.sin(t * 1.7 + seed);
      coreSprite.scale.setScalar((compact ? 0.22 : 0.34) * pulse);
      for (const st of stars) {
        const tw = 0.68 + 0.42 * Math.pow(0.5 + 0.5 * Math.sin(t * st.speed + st.phase), 2);
        st.sprite.scale.setScalar(st.base * tw);
        (st.sprite.material as THREE.SpriteMaterial).opacity = 0.55 + 0.35 * tw;
      }
    });
  }

  // 2. PRISMATIC RAINBOW ULTRA-FINE GOSSAMER LIGHT FILAMENTS (Reference Image 2 — pure obsidian black void, ZERO muddy discs!)
  if (hasPrism) {
    const wispGroup = new THREE.Group();
    wispGroup.userData.noAO = true;
    wispGroup.userData.noFrame = true;
    const wispCount = compact ? 4 : 7;
    const rainbowStops = [
      new THREE.Color("#3a7bff"),
      new THREE.Color("#6b58ff"),
      new THREE.Color("#2ec4ff"),
      new THREE.Color("#ffe340"),
      new THREE.Color("#ff4a2e"),
    ];
    const wisps: { mesh: THREE.Mesh; ph: number; sp: number }[] = [];
    for (let i = 0; i < wispCount; i++) {
      // Sweeping gracefully upward & to the upper-right/upper-left like Reference Image 2's silk aura threads!
      const a = -0.9 + (i / Math.max(1, wispCount - 1)) * 2.4 + (rnd() - 0.5) * 0.25;
      const r0 = 0.28 + rnd() * 0.24;
      const reach = (compact ? 0.55 : 1.05) + rnd() * 0.36;
      const lift = 0.28 + rnd() * 0.62;
      const sweep = (i % 2 === 0 ? 1 : -1) * (0.26 + rnd() * 0.28);
      const curve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(Math.sin(a) * r0, 0.16 + rnd() * 0.14, Math.cos(a) * r0 * 0.3),
        new THREE.Vector3(Math.sin(a + sweep * 0.3) * (reach * 0.52), lift * 0.52, Math.cos(a + sweep * 0.3) * (reach * 0.18)),
        new THREE.Vector3(Math.sin(a + sweep * 0.72) * (reach * 0.92), lift * 0.95, Math.cos(a + sweep * 0.72) * (reach * 0.22)),
        new THREE.Vector3(Math.sin(a + sweep * 1.15) * reach, lift * 1.24, Math.cos(a + sweep * 1.15) * (reach * 0.26)),
      );
      const segs = 26;
      const geo = new THREE.TubeGeometry(curve, segs, compact ? 0.0018 : 0.0024, 4, false);
      const posAttr = geo.attributes.position;
      const cols = new Float32Array(posAttr.count * 3);
      const colA = new THREE.Color();
      const ringSize = 5;
      const cOffset = (i * 0.31) % 1;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const fade = Math.sin(u * Math.PI) * (1 - u * 0.22);
        const idx = ((u * 1.1 + cOffset) % 1) * (rainbowStops.length - 1);
        const i0 = Math.floor(idx), i1 = Math.min(rainbowStops.length - 1, i0 + 1);
        colA.copy(rainbowStops[i0]).lerp(rainbowStops[i1], idx - i0).multiplyScalar(1.45 * fade);
        for (let r = 0; r < ringSize; r++) {
          const vi = s * ringSize + r;
          cols[vi * 3] = colA.r;
          cols[vi * 3 + 1] = colA.g;
          cols[vi * 3 + 2] = colA.b;
        }
      }
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: compact ? 0.55 : 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.noAO = true;
      mesh.userData.noFrame = true;
      wispGroup.add(mesh);
      wisps.push({ mesh, ph: rnd() * Math.PI * 2, sp: 0.62 + rnd() * 0.42 });
    }
    bloom.add(wispGroup);

    // Subtle lime-gold chartreuse throat glow right around the lily stamen base (matches Reference Image 2!)
    const throatTex = softDisc("rgba(210,255,135,0.92)", "rgba(80,225,255,0)");
    const throatMat = new THREE.SpriteMaterial({
      map: throatTex,
      color: new THREE.Color("#c4ff78"),
      transparent: true,
      opacity: compact ? 0.28 : 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    throatMat.userData.own = true;
    const throat = new THREE.Sprite(throatMat);
    throat.position.set(0, 0.14, 0.06);
    throat.scale.setScalar(compact ? 0.28 : 0.40);
    throat.userData.noAO = true;
    throat.userData.noFrame = true;
    bloom.add(throat);

    animators.push((t) => {
      for (const w of wisps) {
        w.mesh.rotation.y = Math.sin(t * w.sp + w.ph) * 0.06;
        w.mesh.rotation.z = Math.cos(t * w.sp * 0.8 + w.ph) * 0.035;
      }
      throat.scale.setScalar((compact ? 0.28 : 0.40) * (0.94 + 0.06 * Math.sin(t * 1.9 + seed)));
    });
  }

  // 3. BIOLUMINESCENT ELECTRIC STAMENS & RICH ROYAL-VIOLET HALO (Reference Image 3!)
  if (hasBiolum) {
    const neonHue = spec.fluorescent && !spec.fluorescentSelf
      ? new THREE.Color(spec.fluorescent)
      : luminousHueFor(tone, spec.fluorescent ?? "#7c48ff");
    const lightTint = neonHue.clone().lerp(new THREE.Color("#ffffff"), 0.48);
    const glowStamenMat = new THREE.MeshStandardMaterial({
      color: lightTint,
      emissive: neonHue,
      emissiveIntensity: 1.65,
      roughness: 0.30,
    });
    const glowAntherMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: lightTint,
      emissiveIntensity: 2.1,
      roughness: 0.22,
    });
    bloom.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const part = mesh.userData.headPart as string | undefined;
      if (part === "stamen") mesh.material = glowStamenMat;
      else if (part === "anther") mesh.material = glowAntherMat;
    });

    const haloTex = softDisc("rgba(255,255,255,0.68)", "rgba(255,255,255,0)");
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: neonHue.clone().multiplyScalar(1.05),
      transparent: true,
      opacity: compact ? 0.16 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    haloMat.userData.own = true;
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 0.18, -0.08);
    halo.scale.setScalar(compact ? 0.86 : 1.32);
    halo.userData.noAO = true;
    halo.userData.noFrame = true;
    bloom.add(halo);

    animators.push((t) => {
      const b = 0.93 + 0.07 * Math.sin(t * 1.6 + seed * 1.3);
      halo.scale.setScalar((compact ? 0.86 : 1.32) * b);
      glowStamenMat.emissiveIntensity = 1.55 + 0.22 * Math.sin(t * 2.0 + seed);
    });
  }

  if (!animators.length) return null;
  return (t: number) => {
    for (const fn of animators) fn(t);
  };
}

/**
 * Fine-Art Dark Midnight Botanical Portrait (`setting === "portrait"`):
 *  · Exact camera framing & hero tilt angles matching Reference Images 1, 2 & 3!
 *  · Supports 1 (single), 2 (double), 3 (triple), or 4–7 (layered diagonal cluster) bare stems of ANY flower!
 *  · Smooth interactive cursor response: moving the mouse leans the blooms gently & shifts optical prism/sapphire sheen!
 */
export function luminousPortrait(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group();
  const rnd = random(spec.seed + 31);
  const pick = picker(spec);
  const count = THREE.MathUtils.clamp(spec.count || 1, 1, 7);
  const hasCrystal = spec.effects.includes("crystaldew");
  const hasPrism = spec.effects.includes("prism");
  const hasBiolum = spec.effects.includes("biolum");
  const first = pick(0);
  const isSpiderLily = first.form === "spiderlily";
  const isWideBloom = !first.form && (first.kind === "peony" || first.kind === "lotus" || first.kind === "sunflower")
    || first.form === "hydrangea" || first.form === "protea" || first.form === "solaris" || first.form === "nebulalotus";
  // Generous horizontal & depth separation for wide multi-bloom portraits (peonies, lotuses, sunflowers) so
  // lush outer petals NEVER clip or intersect through each other!
  const sepX = isWideBloom && count >= 2 ? 1.48 : 1.0;
  const sepY = isWideBloom && count >= 2 ? 1.24 : 1.0;
  const sepZ = isWideBloom && count >= 2 ? 1.85 : 1.0;

  type StemSlot = { x: number; y: number; z: number; tiltX: number; tiltZ: number; yaw: number; scale: number; leanX: number };
  const layouts: Record<number, StemSlot[]> = {
    1: [
      {
        x: 0.0,
        y: hasPrism ? 0.12 : hasCrystal ? 0.28 : 0.20,
        z: 0.08,
        // Crystal Peony angled toward elevated macro lens to expose crystal dew heart + 4 serrated sapphire leaves below;
        // Prismatic Oriental Lily tilted gracefully toward viewer with ALL 6 broad petals + curving stem cleanly framed!
        tiltX: hasPrism && first.kind === "lily" ? 0.80 : hasCrystal ? 0.54 : 0.72,
        tiltZ: hasPrism ? -0.18 : -0.04,
        yaw: hasPrism ? -0.26 : 0.08,
        scale: hasPrism && first.kind === "lily" ? 1.12 : hasCrystal ? 1.04 : 1.08,
        leanX: hasPrism ? 0.10 : -0.05,
      },
    ],
    2: [
      { x: -0.46 * sepX, y: 0.26 * sepY, z: 0.16 * sepZ, tiltX: 0.72, tiltZ: 0.15, yaw: 0.22, scale: isWideBloom ? 0.96 : 1.06, leanX: -0.18 },
      { x: 0.48 * sepX, y: -0.20 * sepY, z: -0.16 * sepZ, tiltX: 0.74, tiltZ: -0.18, yaw: -0.24, scale: isWideBloom ? 0.90 : 0.98, leanX: 0.20 },
    ],
    3: [
      { x: -0.04, y: 0.36 * sepY, z: -0.18 * sepZ, tiltX: 0.68, tiltZ: 0.05, yaw: 0.06, scale: isWideBloom ? 0.92 : 1.04, leanX: -0.04 },
      { x: 0.64 * sepX, y: -0.12 * sepY, z: 0.20 * sepZ, tiltX: 0.72, tiltZ: -0.20, yaw: -0.24, scale: isWideBloom ? 0.86 : 0.95, leanX: 0.24 },
      { x: -0.64 * sepX, y: -0.22 * sepY, z: 0.14 * sepZ, tiltX: 0.70, tiltZ: 0.22, yaw: 0.26, scale: isWideBloom ? 0.84 : 0.91, leanX: -0.24 },
    ],
    4: [
      { x: -0.18, y: 0.28, z: 0.16, tiltX: 0.78, tiltZ: 0.12, yaw: 0.14, scale: 1.06, leanX: -0.08 },
      { x: 0.56, y: -0.18, z: 0.22, tiltX: 0.80, tiltZ: -0.18, yaw: -0.22, scale: 0.96, leanX: 0.22 },
      { x: -0.82, y: -0.44, z: -0.22, tiltX: 0.74, tiltZ: 0.24, yaw: 0.26, scale: 0.76, leanX: -0.30 },
      { x: -0.12, y: -0.62, z: -0.42, tiltX: 0.70, tiltZ: 0.06, yaw: 0.08, scale: 0.68, leanX: -0.06 },
    ],
    5: [
      // Exact Reference Image 3 diagonal anime-cinematic spider lily composition:
      // 2 dramatic foreground heroes facing the viewer + 3 smaller misty blooms tucked lower-left!
      { x: -0.20, y: 0.24, z: 0.20, tiltX: 0.86, tiltZ: 0.16, yaw: 0.14, scale: 1.08, leanX: -0.06 },
      { x: 0.60, y: -0.34, z: 0.28, tiltX: 0.84, tiltZ: -0.14, yaw: -0.18, scale: 0.94, leanX: 0.22 },
      { x: -1.04, y: -0.56, z: -0.18, tiltX: 0.76, tiltZ: 0.22, yaw: 0.26, scale: 0.64, leanX: -0.34 },
      { x: -0.44, y: -0.70, z: -0.42, tiltX: 0.74, tiltZ: 0.08, yaw: 0.12, scale: 0.62, leanX: -0.14 },
      { x: -0.80, y: -0.86, z: -0.52, tiltX: 0.72, tiltZ: 0.16, yaw: 0.18, scale: 0.52, leanX: -0.24 },
    ],
    6: [
      { x: -0.18, y: 0.24, z: 0.18, tiltX: 0.82, tiltZ: 0.12, yaw: 0.14, scale: 1.04, leanX: -0.06 },
      { x: 0.56, y: -0.24, z: 0.24, tiltX: 0.82, tiltZ: -0.16, yaw: -0.20, scale: 0.94, leanX: 0.20 },
      { x: -0.88, y: -0.42, z: -0.16, tiltX: 0.74, tiltZ: 0.22, yaw: 0.26, scale: 0.70, leanX: -0.28 },
      { x: -0.04, y: -0.58, z: -0.36, tiltX: 0.72, tiltZ: -0.06, yaw: -0.08, scale: 0.66, leanX: 0.04 },
      { x: -0.54, y: -0.78, z: -0.48, tiltX: 0.70, tiltZ: 0.16, yaw: 0.20, scale: 0.58, leanX: -0.18 },
      { x: 0.74, y: -0.70, z: -0.42, tiltX: 0.72, tiltZ: -0.20, yaw: -0.24, scale: 0.60, leanX: 0.26 },
    ],
    7: [
      { x: -0.16, y: 0.26, z: 0.18, tiltX: 0.82, tiltZ: 0.10, yaw: 0.12, scale: 1.04, leanX: -0.05 },
      { x: 0.54, y: -0.22, z: 0.24, tiltX: 0.82, tiltZ: -0.16, yaw: -0.20, scale: 0.94, leanX: 0.20 },
      { x: -0.82, y: -0.34, z: -0.10, tiltX: 0.74, tiltZ: 0.22, yaw: 0.26, scale: 0.74, leanX: -0.26 },
      { x: 0.04, y: -0.52, z: -0.30, tiltX: 0.72, tiltZ: -0.06, yaw: -0.08, scale: 0.68, leanX: 0.04 },
      { x: -0.52, y: -0.74, z: -0.46, tiltX: 0.70, tiltZ: 0.14, yaw: 0.18, scale: 0.60, leanX: -0.18 },
      { x: 0.74, y: -0.68, z: -0.42, tiltX: 0.72, tiltZ: -0.20, yaw: -0.24, scale: 0.62, leanX: 0.26 },
      { x: -1.04, y: -0.82, z: -0.52, tiltX: 0.70, tiltZ: 0.26, yaw: 0.28, scale: 0.54, leanX: -0.34 },
    ],
  };

  const slots = layouts[count] ?? layouts[1];
  const blooms: THREE.Object3D[] = [];
  const updaters: ((t: number) => void)[] = [];
  const stemEntries: { holder: THREE.Group; ph: number; sp: number; baseRx: number; baseRz: number; depthWeight: number }[] = [];
  const BASE = -2.05;

  // Glowing translucent violet-magenta stems for bioluminescent spider lilies (matches Reference Image 3!)
  const leadTone = first.tone;
  const neonCol = luminousHueFor(leadTone, hasCrystal ? "#3892ff" : hasPrism ? "#b8f4ff" : "#7c48ff");
  const bioStemMat = hasBiolum && isSpiderLily
    ? new THREE.MeshStandardMaterial({
        color: neonCol.clone().lerp(new THREE.Color("#2c144a"), 0.45),
        emissive: neonCol,
        emissiveIntensity: 0.58,
        roughness: 0.45,
      })
    : null;

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const { kind, tone, form } = pick(i);
    const holder = new THREE.Group();
    const sunflower = kind === "sunflower";
    const strap = kind === "tulip" || kind === "lily" || kind === "lotus";
    const isDandelion = form === "dandelion";
    const isSpider = form === "spiderlily";
    const useHero = !form && (kind === "rose" || kind === "peony" || kind === "lily");
    const variant = isDandelion ? 0 : useHero ? HERO_ROSE : headVariants[kind] - 1;

    const head = flower(kit, kind, tone, variant, form);
    head.position.set(slot.x, slot.y, slot.z);
    const rx = sunflower ? 1.12 : slot.tiltX;
    head.rotation.set(rx, slot.yaw, slot.tiltZ, "YXZ");
    const headSc = slot.scale * headScale[kind] * (form ? (formScale[form] ?? 1) : 1) * (kind === "peony" && !form ? (count === 1 ? 1.18 : 1.0) : 1);
    head.scale.setScalar(headSc);
    holder.add(head);
    head.updateMatrix();
    blooms.push(head);

    // Attach bespoke crystal dew glass bubbles, prism gossamer wisps, or bioluminescent glowing stamens/halo!
    const decoUpdate = decorateLuminousBloom(head, spec, tone, spec.seed + 71 + i * 29, { compact: count >= 4 && i >= 2 });
    if (decoUpdate) updaters.push(decoUpdate);

    // Graceful sculpted botanical stem extending smoothly below the bottom frame edge
    const weight = stemWeight(kind, form);
    const girth = 0.025 * weight * Math.min(1.12, slot.scale);
    const joint = neckOf(kit, head, girth, sunflower ? 0.28 : 0.18);
    holder.add(joint.receptacle);

    const stemBottomX = slot.x * 0.72 - slot.leanX * 0.45;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(stemBottomX, BASE, slot.z * 0.65),
      new THREE.Vector3(THREE.MathUtils.lerp(stemBottomX, slot.x, 0.36) + slot.leanX * 0.34, THREE.MathUtils.lerp(BASE, slot.y, 0.34), slot.z * 0.78),
      new THREE.Vector3(THREE.MathUtils.lerp(stemBottomX, slot.x, 0.72) - slot.leanX * 0.16, THREE.MathUtils.lerp(BASE, slot.y, 0.70), slot.z * 0.92),
      ...joint.points,
    ]);
    const stemMat = bioStemMat ?? (form === "twig" ? kit.part("bark") : kit.stem);
    const stemMesh = new THREE.Mesh(taperedTube(stemCurve, 40, girth * 1.15, girth * 0.74, 8), stemMat);
    stemMesh.castShadow = true;
    holder.add(stemMesh);

    // Rich botanical serrated leaves stepping cleanly below the bloom (4 dramatic sapphire-rim leaves on hero Crystal Peony!)
    if (!isSpider && form !== "twig") {
      const { leaf } = isDandelion ? { leaf: kit.geometry("leaf:dandelion", () => dandelionLeafGeometry()) } : stemLeaf(kit, kind);
      const toothed = !isDandelion && (kind === "daisy" || kind === "peony");
      const leafing = Math.min(1.1, Math.max(0.62, weight / 0.85)) * Math.min(1.08, slot.scale);
      const nodePos = new THREE.Vector3();
      const nodes = count === 1
        ? (strap
            ? [{ t: 0.44, yaw: 1.35, scale: 0.84 }, { t: 0.62, yaw: -1.42, scale: 0.76 }]
            : [
                { t: 0.48, yaw: -1.25, scale: 1.04 },
                { t: 0.56, yaw: 1.15, scale: 0.98 },
                { t: 0.67, yaw: 1.95, scale: 1.12 },
                { t: 0.73, yaw: -1.85, scale: 0.94 },
              ])
        : [{ t: 0.52, yaw: (i % 2 ? 1 : -1) * 1.45, scale: 0.86 }, { t: 0.72, yaw: (i % 2 ? -1 : 1) * 1.55, scale: 0.76 }];
      for (const { t, yaw, scale } of nodes) {
        stemCurve.getPointAt(t, nodePos);
        const lMesh = new THREE.Mesh(leaf, kit.green);
        lMesh.position.copy(nodePos).add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.018));
        const pitch = isDandelion ? 1.15 : strap ? 0.44 : sunflower ? 0.76 : 0.82;
        lMesh.rotation.set(-pitch, yaw, 0, "YXZ");
        lMesh.scale.setScalar(scale * (toothed ? 1.58 : 1) * leafing);
        lMesh.castShadow = true;
        holder.add(lMesh);
      }
    }

    group.add(holder);
    stemEntries.push({ holder, ph: rnd() * Math.PI * 2, sp: 0.72 + rnd() * 0.35, baseRx: 0, baseRz: 0, depthWeight: 0.65 + slot.scale * 0.45 });
  }

  // Dedicated studio fine-art lighting sculpted to match each reference photo!
  if (hasCrystal) {
    // Warm inner pearlescent core bounce + dramatic electric cobalt-sapphire left/right studio rim lights!
    const coreLight = new THREE.PointLight("#ffebff", 1.85, 3.2, 1.8);
    coreLight.position.set(0.0, 0.48, 0.36);
    const rimLeft = new THREE.PointLight("#1882ff", 4.2, 8.5, 1.35);
    rimLeft.position.set(-1.65, 1.35, -0.15);
    const rimRight = new THREE.PointLight("#288eff", 2.9, 8.0, 1.4);
    rimRight.position.set(1.55, 0.95, -0.25);
    group.add(coreLight, rimLeft, rimRight);
  } else if (hasPrism) {
    // Crisp high-contrast studio key for silky white Oriental lily petals + subtle spectral side fills!
    const prismKey = new THREE.PointLight("#fffaf2", 2.1, 7.5, 1.35);
    prismKey.position.set(0.35, 1.25, 1.85);
    const prismCool = new THREE.PointLight("#48b6ff", 1.45, 7.5, 1.4);
    prismCool.position.set(-1.45, 0.85, 0.55);
    const prismWarm = new THREE.PointLight("#ff9852", 1.15, 7.5, 1.4);
    prismWarm.position.set(1.45, 0.15, 0.55);
    group.add(prismKey, prismCool, prismWarm);
  } else if (hasBiolum) {
    const bioLight = new THREE.PointLight(neonCol, 2.5, 8.5, 1.4);
    bioLight.position.set(0.0, 0.35, 1.15);
    group.add(bioLight);
  }

  // Subtle midnight sapphire atmospheric spotlight halo behind the crystal dew peony (matches Reference Image 1!)
  if (hasCrystal) {
    const bgTex = softDisc("rgba(36,88,168,0.42)", "rgba(8,18,40,0)");
    const bgMat = new THREE.SpriteMaterial({
      map: bgTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    bgMat.userData.own = true;
    const bgGlow = new THREE.Sprite(bgMat);
    bgGlow.position.set(0, 0.25, -1.35);
    bgGlow.scale.set(4.6, 4.2, 1);
    bgGlow.userData.noAO = true;
    bgGlow.userData.noFrame = true;
    bgGlow.renderOrder = -1;
    group.add(bgGlow);
  }

  // Ultra-subtle floating luminous micro-motes (kept minimal & whisper-fine so they never clutter the hero bloom!)
  const moteCount = hasPrism ? 14 : 20;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = Array.from({ length: moteCount }, () => [
    (rnd() - 0.5) * (count > 2 ? 3.2 : 2.2),
    -1.1 + rnd() * 2.5,
    -0.5 + (rnd() - 0.5) * 1.4,
    rnd() * Math.PI * 2,
    0.03 + rnd() * 0.04,
  ]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteTex = softDisc("rgba(255,255,255,0.92)", "rgba(255,255,255,0)");
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    size: hasCrystal ? 0.032 : 0.042,
    transparent: true,
    opacity: hasPrism ? 0.32 : 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: hasCrystal ? new THREE.Color("#b6dcff").multiplyScalar(1.3) : hasPrism ? new THREE.Color("#e8f8ff").multiplyScalar(1.2) : neonCol.clone().lerp(new THREE.Color("#ffffff"), 0.35).multiplyScalar(1.35),
  });
  moteMat.userData.own = true;
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  motes.userData.noFrame = true;
  group.add(motes);

  // Tight cinematic macro framing matching Reference Images 1, 2 & 3 with clean headroom & visible botanical stem/leaves!
  const isSingleHero = count === 1;
  const spreadX = isSingleHero ? 0.84 : count === 2 ? (isWideBloom ? 1.42 : 1.18) : count === 3 ? (isWideBloom ? 1.62 : 1.34) : 1.56;
  const camDist = isSingleHero
    ? (hasPrism ? 4.55 : hasCrystal ? 5.25 : 4.55)
    : count === 2
      ? (isWideBloom ? 5.45 : 5.05)
      : count === 3
        ? (isWideBloom ? 5.85 : 5.35)
        : isSpiderLily
          ? 5.65
          : 5.55;
  const targetAbove = isSingleHero
    ? (hasCrystal ? 1.56 : hasPrism ? 2.02 : 1.98)
    : isSpiderLily
      ? 1.98
      : 2.00;
  const camPitch = isSingleHero
    ? (hasCrystal ? 0.22 : hasPrism ? 0.10 : 0.14)
    : isSpiderLily
      ? 0.05
      : 0.10;

  return {
    group,
    base: BASE,
    floats: false,
    pedestal: false,
    noAO: true,
    view: {
      above: targetAbove,
      distance: camDist,
      elevation: 0.18,
      radius: spreadX,
    },
    frame: {
      top: isSpiderLily ? 3.05 : 2.85,
      minX: -spreadX,
      maxX: spreadX,
      front: 0.45,
    },
    cameraLimits: {
      maxDistance: camDist * 1.15,
      minZoom: 0.58,
      maxZoom: 1.38,
    },
    pitch: camPitch,
    blooms,
    accent: leadTone,
    spots: [],
    top: new THREE.Vector3(0, 0.92, 0),
    animate(t: number) {
      const px = kit.pointer.value.x;
      const py = kit.pointer.value.y;
      const pAmt = kit.pointerActive.value;
      for (const s of stemEntries) {
        // Gentle living botanical breath + smooth interactive mouse lean!
        const mouseZ = -px * 0.075 * pAmt * s.depthWeight;
        const mouseX = -py * 0.055 * pAmt * s.depthWeight;
        s.holder.rotation.z = Math.sin(t * s.sp + s.ph) * 0.016 + mouseZ;
        s.holder.rotation.x = Math.cos(t * s.sp * 0.7 + s.ph) * 0.011 + mouseX;
      }
      for (const fn of updaters) fn(t);
      for (let i = 0; i < moteCount; i++) {
        const [x0, y0, z0, ph, sp] = moteSeeds[i];
        const y = -1.0 + (((y0 + 1.0 + t * sp) % 2.4) + 2.4) % 2.4;
        motePos[i * 3] = x0 + Math.sin(t * 0.55 + ph) * 0.12 + px * 0.14 * pAmt;
        motePos[i * 3 + 1] = y;
        motePos[i * 3 + 2] = z0 + Math.cos(t * 0.48 + ph) * 0.10;
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
    glow: {
      strength: hasPrism ? 0.48 : hasBiolum ? 0.48 : 0.38,
      radius: hasPrism ? 0.56 : hasBiolum ? 0.54 : 0.44,
      threshold: hasPrism ? 0.88 : hasBiolum ? 0.80 : 0.88,
    },
  };
}
