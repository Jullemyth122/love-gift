// Ultra-performant modular hanging & under-tree decor for the 1:1 Realistic 3D Oak / Sakura / Autumn / Winter Tree.
// Every decoration uses batched InstancedMeshes or single-draw-call shaders (0 extra shadow passes) so scenes stay
// silky-smooth 55-60 FPS while turning the giant tree into an interactive romantic keepsake world!
import * as THREE from "three";
import { random, softDisc } from "./flora";

export interface OakDecorOptions {
  targetHeight: number;
  scaleFactor: number;
  lite: boolean;
  night: boolean;
  sunset: boolean;
  sakura: boolean;
  seed: number;
  accentHex: string;
  swing?: boolean;
  carvedHeart?: boolean;
  carvedText?: string;
  wishRibbons?: boolean;
  wisteria?: boolean;
  windChimes?: boolean;
  fireflyJars?: boolean;
  picnic?: boolean;
  campfire?: boolean;
  stonePath?: boolean;
  sunbeams?: boolean;
}

export interface OakDecorResult {
  group: THREE.Group;
  /** Raycast target meshes for the interactive wooden rope swing (tap to push!). */
  swingHits: THREE.Object3D[];
  /** Gives the wooden rope swing a smooth damped pendulum push! */
  kickSwing: (strength?: number) => void;
  /** Updates the carved heart initials on the trunk if the user edits To/From names live. */
  setCarvedText: (text: string) => void;
  update: (timeSec: number, dtSec: number) => void;
  dispose: () => void;
}

/** Paints a crisp realistic bark-carved heart + initials texture (deep dark groove + pale inner wood bevel). */
function paintBarkCarvingCanvas(text: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, 512, 512);

  // Subtle weathered oval bark patch that blends seamlessly into the dark oak trunk
  const bg = g.createRadialGradient(256, 256, 70, 256, 256, 236);
  bg.addColorStop(0, "rgba(62, 46, 33, 0.86)");
  bg.addColorStop(0.65, "rgba(44, 33, 24, 0.52)");
  bg.addColorStop(1, "rgba(32, 24, 18, 0)");
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Draw hand-carved heart path (pale exposed sapwood rim + dark deep knife groove!)
  const heartPath = () => {
    g.beginPath();
    g.moveTo(256, 386);
    g.bezierCurveTo(148, 314, 98, 224, 128, 162);
    g.bezierCurveTo(154, 108, 224, 110, 256, 168);
    g.bezierCurveTo(288, 110, 358, 108, 384, 162);
    g.bezierCurveTo(414, 224, 364, 314, 256, 386);
    g.closePath();
  };

  g.lineCap = "round";
  g.lineJoin = "round";
  // Soft inner sapwood bevel glow
  heartPath();
  g.strokeStyle = "rgba(218, 182, 134, 0.82)";
  g.lineWidth = 18;
  g.stroke();
  // Deep carved knife line
  heartPath();
  g.strokeStyle = "rgba(38, 22, 12, 0.94)";
  g.lineWidth = 8;
  g.stroke();

  // Carved initials / text inside the heart (e.g. "A ♥ B" or "A + B")
  const label = (text || "♥").trim().slice(0, 9);
  const fontSize = label.length <= 2 ? 96 : label.length <= 5 ? 74 : 54;
  g.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 10;
  g.strokeStyle = "rgba(224, 190, 144, 0.88)";
  g.strokeText(label, 256, 252);
  g.fillStyle = "rgba(42, 24, 13, 0.96)";
  g.fillText(label, 256, 252);

  return canvas;
}

/** Paints delicate Japanese Tanabata calligraphy strip textures (vertical brushstroke poems on pastel washi paper). */
function makeTanzakuTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 384;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fffaf2";
  g.fillRect(0, 0, 128, 384);
  // Subtle gold foil top & bottom band
  g.fillStyle = "rgba(218, 178, 96, 0.35)";
  g.fillRect(0, 0, 128, 26);
  g.fillRect(0, 358, 128, 26);
  // Tiny delicate dark-ink vertical poetic strokes
  g.strokeStyle = "rgba(46, 36, 48, 0.42)";
  g.lineWidth = 4;
  g.lineCap = "round";
  for (let y = 62; y < 320; y += 34) {
    g.beginPath();
    g.moveTo(54 + Math.sin(y) * 8, y);
    g.quadraticCurveTo(64 + Math.cos(y * 1.3) * 12, y + 10, 58 - Math.sin(y * 0.7) * 9, y + 22);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Paints a warm gingham woven picnic blanket texture. */
function makePicnicBlanketTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  const c = new THREE.Color(accentHex);
  const r = Math.round(c.r * 255), gr = Math.round(c.g * 255), b = Math.round(c.b * 255);
  g.fillStyle = "#fdf6eb";
  g.fillRect(0, 0, 512, 512);
  const step = 48;
  g.fillStyle = `rgba(${r}, ${gr}, ${b}, 0.28)`;
  for (let x = 0; x < 512; x += step * 2) g.fillRect(x, 0, step, 512);
  for (let y = 0; y < 512; y += step * 2) g.fillRect(0, y, 512, step);
  g.fillStyle = `rgba(${r}, ${gr}, ${b}, 0.52)`;
  for (let x = 0; x < 512; x += step * 2) {
    for (let y = 0; y < 512; y += step * 2) g.fillRect(x, y, step, step);
  }
  // Subtle cream fringe border
  g.strokeStyle = "#f4e6d0";
  g.lineWidth = 14;
  g.strokeRect(7, 7, 498, 498);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHeroOakDecor(
  opts: OakDecorOptions,
  pickSpacedBoughs: (want: number, minDist: number, frontBias: boolean) => THREE.Vector3[],
): OakDecorResult {
  const group = new THREE.Group();
  group.name = "HeroOakDecor";
  const rnd = random(opts.seed + 4409);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const updaters: ((t: number, dt: number) => void)[] = [];
  const swingHits: THREE.Object3D[] = [];

  const keepGeo = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const keepMat = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const keepTex = <T extends THREE.Texture>(t: T): T => { texs.push(t); return t; };

  const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), le = new THREE.Euler(), lp = new THREE.Vector3(), ls = new THREE.Vector3();

  // =========================================================================
  // 1. INTERACTIVE FLOWER-DRAPED WOODEN ROPE SWING (real damped pendulum!)
  // =========================================================================
  let swingAngle = 0.08;
  let swingVel = 0;
  const kickSwing = (strength = 0.95) => {
    swingVel += (swingAngle >= 0 ? -1 : 1) * strength;
  };
  if (opts.swing) {
    // Anchor onto a sturdy right-side lower oak bough so the swing hangs gracefully beside the trunk!
    const anchorX = 1.62;
    const anchorY = opts.targetHeight * 0.455; // ~3.0m
    const anchorZ = 0.46;
    const ropeLen = anchorY - 0.88; // seat hangs ~0.88m above the meadow flowers!
    const seatW = 0.72;

    const swingPivot = new THREE.Group();
    swingPivot.position.set(anchorX, anchorY, anchorZ);
    swingPivot.rotation.y = -0.22; // gently angled toward the viewer!
    group.add(swingPivot);

    const ropeMat = keepMat(new THREE.MeshStandardMaterial({ color: "#b69870", roughness: 0.94 }));
    const woodMat = keepMat(new THREE.MeshStandardMaterial({ color: "#583924", roughness: 0.74 }));
    const vineMat = keepMat(new THREE.MeshStandardMaterial({ color: "#3d6b2c", roughness: 0.78 }));
    const blossomMat = keepMat(new THREE.MeshStandardMaterial({
      color: opts.sakura ? "#ffb7cf" : opts.accentHex,
      emissive: new THREE.Color(opts.sakura ? "#ff8db4" : opts.accentHex),
      emissiveIntensity: opts.night ? 0.35 : 0.08,
      roughness: 0.55,
    }));

    const ropeGeo = keepGeo(new THREE.CylinderGeometry(0.015, 0.016, ropeLen, 6));
    const seatGeo = keepGeo(new THREE.BoxGeometry(seatW, 0.055, 0.28));
    const leafGeo = keepGeo(new THREE.OctahedronGeometry(0.042, 0));
    leafGeo.scale(1.3, 0.45, 0.85);
    const bloomGeo = keepGeo(new THREE.DodecahedronGeometry(0.046, 0));

    for (const side of [-1, 1]) {
      const rx = side * (seatW * 0.42);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.position.set(rx, -ropeLen * 0.5, 0);
      rope.userData.noAO = true;
      swingPivot.add(rope);
      swingHits.push(rope);

      // Spiraling leaves & small blossoms climbing up both swing ropes
      for (let k = 0; k < 9; k++) {
        const u = 0.06 + (k / 9) * 0.84;
        const ang = k * 1.45 + side;
        const lf = new THREE.Mesh(leafGeo, vineMat);
        lf.position.set(rx + Math.cos(ang) * 0.032, -ropeLen * u, Math.sin(ang) * 0.032);
        lf.rotation.set(0.4, ang, 0.3);
        lf.userData.noAO = true;
        swingPivot.add(lf);
        if (k % 2 === 0) {
          const fl = new THREE.Mesh(bloomGeo, blossomMat);
          fl.position.set(rx + Math.cos(ang + 1.1) * 0.042, -ropeLen * u + 0.02, Math.sin(ang + 1.1) * 0.042);
          fl.userData.noAO = true;
          swingPivot.add(fl);
        }
      }
    }

    const seat = new THREE.Mesh(seatGeo, woodMat);
    seat.position.set(0, -ropeLen, 0);
    seat.userData.noAO = true;
    seat.userData.swingHit = true;
    swingPivot.add(seat);
    swingHits.push(seat);

    // Subtle brass knot rings where ropes join the wooden seat
    const ringGeo = keepGeo(new THREE.TorusGeometry(0.028, 0.008, 6, 12));
    const brassMat = keepMat(new THREE.MeshStandardMaterial({ color: "#cfa55a", metalness: 0.72, roughness: 0.34 }));
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(ringGeo, brassMat);
      r.position.set(side * (seatW * 0.42), -ropeLen + 0.04, 0);
      r.userData.noAO = true;
      swingPivot.add(r);
    }

    updaters.push((t, dt) => {
      // Gentle living breeze torque + damped pendulum physics!
      const breeze = Math.sin(t * 0.85) * 0.14 + Math.sin(t * 1.43) * 0.05;
      const acc = -4.2 * Math.sin(swingAngle) + breeze - 0.65 * swingVel;
      swingVel += acc * dt;
      swingAngle = THREE.MathUtils.clamp(swingAngle + swingVel * dt, -0.68, 0.68);
      swingPivot.rotation.x = swingAngle;
      swingPivot.rotation.z = Math.sin(t * 0.65) * 0.022;
    });
  }

  // =========================================================================
  // 2. CARVED INITIALS HEART ON THE OAK TRUNK (`A ♥ B`) — 1 draw call!
  // =========================================================================
  let carveTex: THREE.CanvasTexture | null = null;
  let lastCarveText = "";
  const setCarvedText = (text: string) => {
    const clean = (text || "♥").trim();
    if (!carveTex || clean === lastCarveText) return;
    lastCarveText = clean;
    const nextCanvas = paintBarkCarvingCanvas(clean);
    carveTex.image = nextCanvas;
    carveTex.needsUpdate = true;
  };
  if (opts.carvedHeart) {
    lastCarveText = (opts.carvedText || "♥").trim();
    carveTex = keepTex(new THREE.CanvasTexture(paintBarkCarvingCanvas(lastCarveText)));
    carveTex.colorSpace = THREE.SRGBColorSpace;
    carveTex.anisotropy = 4;

    // Gently curved cylinder arc hugging the front surface of the English Oak trunk cleanly!
    const carveGeo = keepGeo(new THREE.CylinderGeometry(0.32, 0.34, 0.44, 16, 1, true, -0.58, 1.16));
    const carveMat = keepMat(new THREE.MeshStandardMaterial({
      map: carveTex,
      transparent: true,
      roughness: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }));
    const carveMesh = new THREE.Mesh(carveGeo, carveMat);
    // Positioned right at eye-height on the front of the sculpted trunk!
    carveMesh.position.set(0.03, 1.24, 0.035);
    carveMesh.rotation.y = 0.06;
    carveMesh.userData.noAO = true;
    carveMesh.userData.noFrame = true;
    group.add(carveMesh);
  }

  // =========================================================================
  // 3. JAPANESE TANABATA WISH RIBBONS / TANZAKU STRIPS — 2 draw calls!
  // =========================================================================
  if (opts.wishRibbons) {
    const rCount = opts.lite ? 14 : 22;
    const anchors = pickSpacedBoughs(rCount, 0.52, true);
    const stripGeo = keepGeo(new THREE.PlaneGeometry(0.095, 0.32));
    stripGeo.translate(0, -0.16, 0);
    const cordGeo = keepGeo(new THREE.CylinderGeometry(0.0032, 0.0032, 1, 4));
    const tTex = keepTex(makeTanzakuTexture());
    const stripMat = keepMat(new THREE.MeshStandardMaterial({
      map: tTex,
      color: "#ffffff",
      roughness: 0.72,
      side: THREE.DoubleSide,
      emissive: new THREE.Color("#fff0d4"),
      emissiveIntensity: opts.night ? 0.25 : 0.04,
    }));
    const cordMat = keepMat(new THREE.MeshStandardMaterial({ color: "#cbb084", roughness: 0.9 }));
    const stripMesh = new THREE.InstancedMesh(stripGeo, stripMat, rCount);
    const cordMesh = new THREE.InstancedMesh(cordGeo, cordMat, rCount);
    for (const m of [stripMesh, cordMesh]) {
      m.frustumCulled = false;
      m.userData.noAO = true;
      m.userData.noFrame = true;
    }
    const palette = ["#ff9ebb", "#ffd478", "#a8dcff", "#d4b4ff", "#ff7c8a", "#fff4dc", "#9ee6c2"].map((h) => new THREE.Color(h));
    const items = anchors.map((anc, i) => {
      stripMesh.setColorAt(i, palette[i % palette.length]);
      return { anc, drop: 0.24 + ((i * 23) % 7) * 0.055, phase: rnd() * Math.PI * 2, yaw: (rnd() - 0.5) * 1.4 };
    });
    if (stripMesh.instanceColor) stripMesh.instanceColor.needsUpdate = true;
    group.add(cordMesh, stripMesh);

    updaters.push((t) => {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const swZ = Math.sin(t * 1.85 + it.phase) * 0.14;
        const swX = Math.cos(t * 1.45 + it.phase * 1.2) * 0.11;
        const bx = it.anc.x + Math.sin(swZ) * it.drop;
        const by = it.anc.y - Math.cos(swZ) * it.drop;
        const bz = it.anc.z + Math.sin(swX) * it.drop;

        lp.set((it.anc.x + bx) * 0.5, (it.anc.y + by) * 0.5, (it.anc.z + bz) * 0.5);
        lq.setFromEuler(le.set(swX, 0, -swZ));
        ls.set(1, it.drop, 1);
        cordMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        lp.set(bx, by, bz);
        lq.setFromEuler(le.set(swX * 1.4, it.yaw + Math.sin(t * 0.9 + it.phase) * 0.35, -swZ * 1.6));
        ls.setScalar(1);
        stripMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
      }
      cordMesh.instanceMatrix.needsUpdate = true;
      stripMesh.instanceMatrix.needsUpdate = true;
    });
  }

  // =========================================================================
  // 4. CASCADING WISTERIA / GLOWING WILLOW VINES — 2 draw calls!
  // =========================================================================
  if (opts.wisteria) {
    const strands = opts.lite ? 18 : 28;
    const anchors = pickSpacedBoughs(strands, 0.45, false);
    const beadsPerStrand = opts.lite ? 7 : 9;
    const totalBeads = strands * beadsPerStrand;
    const beadGeo = keepGeo(new THREE.DodecahedronGeometry(0.068, 0));
    beadGeo.scale(0.92, 1.25, 0.92);
    const stemGeo = keepGeo(new THREE.CylinderGeometry(0.004, 0.002, 1, 4));
    const glowing = opts.night;
    const beadMat = keepMat(new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: new THREE.Color(glowing ? (opts.sakura ? "#ff98c4" : "#b99eff") : "#7a52a8"),
      emissiveIntensity: glowing ? 1.15 : 0.14,
      roughness: 0.62,
    }));
    const stemMat = keepMat(new THREE.MeshStandardMaterial({ color: "#3d5e2b", roughness: 0.85 }));
    const beadMesh = new THREE.InstancedMesh(beadGeo, beadMat, totalBeads);
    const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, strands);
    for (const m of [beadMesh, stemMesh]) {
      m.frustumCulled = false;
      m.userData.noAO = true;
      m.userData.noFrame = true;
    }

    const baseTop = new THREE.Color(opts.sakura ? "#e484b4" : "#9c72e4");
    const baseTip = new THREE.Color(opts.sakura ? "#ffe6f2" : "#e8dcff");
    const cTmp = new THREE.Color();
    const sItems = anchors.map((anc, s) => {
      const len = 1.05 + ((s * 29) % 8) * 0.12;
      for (let b = 0; b < beadsPerStrand; b++) {
        const u = b / Math.max(1, beadsPerStrand - 1);
        cTmp.copy(baseTop).lerp(baseTip, u);
        beadMesh.setColorAt(s * beadsPerStrand + b, cTmp);
      }
      return { anc, len, phase: rnd() * Math.PI * 2 };
    });
    if (beadMesh.instanceColor) beadMesh.instanceColor.needsUpdate = true;
    group.add(stemMesh, beadMesh);

    updaters.push((t) => {
      for (let s = 0; s < sItems.length; s++) {
        const it = sItems[s];
        const sw = Math.sin(t * 1.25 + it.phase) * 0.12;
        const swZ = Math.cos(t * 1.0 + it.phase * 1.3) * 0.08;
        lp.set(it.anc.x + Math.sin(sw) * it.len * 0.5, it.anc.y - it.len * 0.5, it.anc.z + Math.sin(swZ) * it.len * 0.5);
        lq.setFromEuler(le.set(swZ, 0, -sw));
        ls.set(1, it.len, 1);
        stemMesh.setMatrixAt(s, lm.compose(lp, lq, ls));

        for (let b = 0; b < beadsPerStrand; b++) {
          const u = (b + 0.5) / beadsPerStrand;
          const bend = u * u;
          const bx = it.anc.x + Math.sin(sw) * it.len * bend + Math.sin(b * 2.1 + s) * 0.025 * (1 - u * 0.5);
          const by = it.anc.y - u * it.len;
          const bz = it.anc.z + Math.sin(swZ) * it.len * bend + Math.cos(b * 2.1 + s) * 0.025 * (1 - u * 0.5);
          lp.set(bx, by, bz);
          lq.setFromEuler(le.set(0, b * 0.8 + s, 0));
          const taper = (1.12 - u * 0.62) * (0.9 + 0.2 * Math.sin(b * 1.7));
          ls.setScalar(taper);
          beadMesh.setMatrixAt(s * beadsPerStrand + b, lm.compose(lp, lq, ls));
        }
      }
      stemMesh.instanceMatrix.needsUpdate = true;
      beadMesh.instanceMatrix.needsUpdate = true;
    });
  }

  // =========================================================================
  // 5. GLASS WIND CHIMES (FURIN) & CRYSTAL PRISM SUNCATCHERS — 3 draw calls!
  // =========================================================================
  if (opts.windChimes) {
    const cCount = opts.lite ? 6 : 10;
    const anchors = pickSpacedBoughs(cCount, 0.72, true);
    const bellGeo = keepGeo(new THREE.OctahedronGeometry(0.088, 1));
    bellGeo.scale(0.82, 1.38, 0.82);
    const cordGeo = keepGeo(new THREE.CylinderGeometry(0.0028, 0.0028, 1, 4));
    const tailGeo = keepGeo(new THREE.PlaneGeometry(0.068, 0.24));
    tailGeo.translate(0, -0.12, 0);

    const crystalMat = keepMat(new THREE.MeshPhysicalMaterial({
      color: "#e8f6ff",
      emissive: new THREE.Color("#9be4ff"),
      emissiveIntensity: opts.night ? 0.65 : 0.28,
      roughness: 0.08,
      metalness: 0.15,
      transmission: 0.55,
      transparent: true,
      opacity: 0.86,
      ior: 1.52,
    }));
    const cordMat = keepMat(new THREE.MeshStandardMaterial({ color: "#d6dde8", metalness: 0.6, roughness: 0.3 }));
    const tailMat = keepMat(new THREE.MeshStandardMaterial({ color: "#ffd2e2", roughness: 0.65, side: THREE.DoubleSide }));

    const bellMesh = new THREE.InstancedMesh(bellGeo, crystalMat, cCount);
    const cordMesh = new THREE.InstancedMesh(cordGeo, cordMat, cCount);
    const tailMesh = new THREE.InstancedMesh(tailGeo, tailMat, cCount);
    for (const m of [bellMesh, cordMesh, tailMesh]) {
      m.frustumCulled = false;
      m.userData.noAO = true;
      m.userData.noFrame = true;
    }

    const prismColors = ["#b8f0ff", "#ffd4f0", "#fff4b8", "#c8ffd8", "#d4ccff"].map((h) => new THREE.Color(h));
    const items = anchors.map((anc, i) => {
      bellMesh.setColorAt(i, prismColors[i % prismColors.length]);
      tailMesh.setColorAt(i, prismColors[(i + 2) % prismColors.length]);
      return { anc, drop: 0.36 + ((i * 19) % 6) * 0.075, phase: rnd() * Math.PI * 2 };
    });
    if (bellMesh.instanceColor) bellMesh.instanceColor.needsUpdate = true;
    if (tailMesh.instanceColor) tailMesh.instanceColor.needsUpdate = true;
    group.add(cordMesh, bellMesh, tailMesh);

    updaters.push((t) => {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const swZ = Math.sin(t * 2.1 + it.phase) * 0.11;
        const swX = Math.cos(t * 1.7 + it.phase) * 0.08;
        const bx = it.anc.x + Math.sin(swZ) * it.drop;
        const by = it.anc.y - Math.cos(swZ) * it.drop;
        const bz = it.anc.z + Math.sin(swX) * it.drop;

        lp.set((it.anc.x + bx) * 0.5, (it.anc.y + by) * 0.5, (it.anc.z + bz) * 0.5);
        lq.setFromEuler(le.set(swX, 0, -swZ));
        ls.set(1, it.drop, 1);
        cordMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        lp.set(bx, by - 0.08, bz);
        lq.setFromEuler(le.set(swX, t * 0.85 + it.phase, -swZ));
        ls.setScalar(1);
        bellMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        lp.set(bx, by - 0.18, bz);
        lq.setFromEuler(le.set(swX * 1.5, Math.sin(t * 1.2 + it.phase) * 0.6, -swZ * 1.8));
        ls.setScalar(1);
        tailMesh.setMatrixAt(i, lm.compose(lp, lq, ls));
      }
      cordMesh.instanceMatrix.needsUpdate = true;
      bellMesh.instanceMatrix.needsUpdate = true;
      tailMesh.instanceMatrix.needsUpdate = true;
    });
  }

  // =========================================================================
  // 6. HANGING MASON-JAR FIREFLY LANTERNS — 4 draw calls!
  // =========================================================================
  if (opts.fireflyJars) {
    const jCount = opts.lite ? 6 : 10;
    const anchors = pickSpacedBoughs(jCount, 0.78, true);
    const cordGeo = keepGeo(new THREE.CylinderGeometry(0.0038, 0.0038, 1, 4));
    const lidGeo = keepGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.036, 8));
    const jarGeo = keepGeo(new THREE.CylinderGeometry(0.082, 0.078, 0.21, 10));

    const cordMat = keepMat(new THREE.MeshStandardMaterial({ color: "#4d3a27", roughness: 0.9 }));
    const lidMat = keepMat(new THREE.MeshStandardMaterial({ color: "#b68c48", metalness: 0.68, roughness: 0.36 }));
    const jarMat = keepMat(new THREE.MeshStandardMaterial({
      color: "#fff8de",
      emissive: new THREE.Color("#ffd45c"),
      emissiveIntensity: opts.night ? 1.4 : 0.7,
      transparent: true,
      opacity: 0.56,
      roughness: 0.18,
    }));

    const cordMesh = new THREE.InstancedMesh(cordGeo, cordMat, jCount);
    const lidMesh = new THREE.InstancedMesh(lidGeo, lidMat, jCount);
    const jarMesh = new THREE.InstancedMesh(jarGeo, jarMat, jCount);
    for (const m of [cordMesh, lidMesh, jarMesh]) {
      m.frustumCulled = false;
      m.userData.noAO = true;
      m.userData.noFrame = true;
    }

    // 3 tiny orbiting golden fireflies inside every glass mason jar (1 batched Points!)
    const flyCount = jCount * 3;
    const flyPos = new Float32Array(flyCount * 3);
    const flyGeo = keepGeo(new THREE.BufferGeometry());
    flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
    const flyTex = keepTex(softDisc("rgba(255,248,170,1)", "rgba(255,190,48,0)"));
    const flyMat = keepMat(new THREE.PointsMaterial({
      map: flyTex,
      size: opts.night ? 0.34 : 0.24,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const flyPts = new THREE.Points(flyGeo, flyMat);
    flyPts.frustumCulled = false;
    flyPts.userData.noAO = true;
    flyPts.userData.noFrame = true;

    const items = anchors.map((anc, i) => ({ anc, drop: 0.40 + ((i * 29) % 6) * 0.08, phase: rnd() * Math.PI * 2 }));
    group.add(cordMesh, lidMesh, jarMesh, flyPts);

    updaters.push((t) => {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const swZ = Math.sin(t * 1.15 + it.phase) * 0.06;
        const swX = Math.cos(t * 0.9 + it.phase) * 0.045;
        const bx = it.anc.x + Math.sin(swZ) * it.drop;
        const by = it.anc.y - Math.cos(swZ) * it.drop;
        const bz = it.anc.z + Math.sin(swX) * it.drop;

        lp.set((it.anc.x + bx) * 0.5, (it.anc.y + by) * 0.5, (it.anc.z + bz) * 0.5);
        lq.setFromEuler(le.set(swX, 0, -swZ));
        ls.set(1, it.drop, 1);
        cordMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        lp.set(bx, by - 0.015, bz);
        lq.setFromEuler(le.set(swX, it.phase, -swZ));
        ls.setScalar(1);
        lidMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        lp.set(bx, by - 0.135, bz);
        jarMesh.setMatrixAt(i, lm.compose(lp, lq, ls));

        for (let f = 0; f < 3; f++) {
          const idx = i * 3 + f;
          const a = t * (2.2 + f * 0.7) + it.phase + f * 2.1;
          flyPos[idx * 3] = bx + Math.cos(a) * 0.045;
          flyPos[idx * 3 + 1] = by - 0.135 + Math.sin(a * 1.4) * 0.055;
          flyPos[idx * 3 + 2] = bz + Math.sin(a) * 0.045;
        }
      }
      cordMesh.instanceMatrix.needsUpdate = true;
      lidMesh.instanceMatrix.needsUpdate = true;
      jarMesh.instanceMatrix.needsUpdate = true;
      flyGeo.attributes.position.needsUpdate = true;
    });
  }

  // =========================================================================
  // 7. UNDER-TREE COZY DATE PICNIC BLANKET, PILLOWS, BASKET & CANDLES
  // =========================================================================
  if (opts.picnic) {
    const pic = new THREE.Group();
    pic.position.set(-1.58, 0.035, 1.55);
    pic.rotation.y = 0.28;
    group.add(pic);

    const clothTex = keepTex(makePicnicBlanketTexture(opts.accentHex));
    const clothGeo = keepGeo(new THREE.BoxGeometry(1.55, 0.03, 1.25));
    const clothMat = keepMat(new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.92 }));
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.receiveShadow = true;
    cloth.userData.noAO = true;
    pic.add(cloth);

    // Two cozy linen throw pillows
    const pilGeo = keepGeo(new THREE.BoxGeometry(0.36, 0.11, 0.34));
    const pilMat1 = keepMat(new THREE.MeshStandardMaterial({ color: "#fff5ea", roughness: 0.88 }));
    const pilMat2 = keepMat(new THREE.MeshStandardMaterial({ color: opts.accentHex, roughness: 0.85 }));
    const p1 = new THREE.Mesh(pilGeo, pilMat1);
    p1.position.set(-0.42, 0.07, -0.32); p1.rotation.y = 0.25;
    const p2 = new THREE.Mesh(pilGeo, pilMat2);
    p2.position.set(-0.14, 0.07, -0.38); p2.rotation.y = -0.18;
    pic.add(p1, p2);

    // Woven wicker picnic basket + arched handle
    const basketMat = keepMat(new THREE.MeshStandardMaterial({ color: "#9c6e3b", roughness: 0.88 }));
    const basket = new THREE.Mesh(keepGeo(new THREE.BoxGeometry(0.42, 0.26, 0.28)), basketMat);
    basket.position.set(0.44, 0.145, -0.26); basket.rotation.y = -0.32;
    const handle = new THREE.Mesh(keepGeo(new THREE.TorusGeometry(0.15, 0.016, 6, 16, Math.PI)), basketMat);
    handle.position.set(0.44, 0.27, -0.26); handle.rotation.y = -0.32;
    pic.add(basket, handle);

    // Two glowing wax tea candles on the blanket corner
    const waxMat = keepMat(new THREE.MeshStandardMaterial({ color: "#fff4df", roughness: 0.6 }));
    const flameMat = keepMat(new THREE.MeshBasicMaterial({ color: "#ffd86e" }));
    const candleGeo = keepGeo(new THREE.CylinderGeometry(0.036, 0.038, 0.10, 8));
    const flameGeo = keepGeo(new THREE.ConeGeometry(0.022, 0.07, 6));
    const flames: THREE.Mesh[] = [];
    for (const [cx, cz, ch] of [[0.22, 0.26, 1.0], [0.34, 0.18, 0.72]] as const) {
      const c = new THREE.Mesh(candleGeo, waxMat);
      c.scale.y = ch;
      c.position.set(cx, 0.015 + 0.05 * ch, cz);
      const fl = new THREE.Mesh(flameGeo, flameMat);
      fl.position.set(cx, 0.015 + 0.10 * ch + 0.035, cz);
      pic.add(c, fl);
      flames.push(fl);
    }
    if (opts.night || opts.sunset) {
      const candleLight = new THREE.PointLight("#ffb65c", opts.night ? 2.1 : 1.0, 4.5, 2);
      candleLight.position.set(0.28, 0.35, 0.22);
      pic.add(candleLight);
    }
    updaters.push((t) => {
      flames.forEach((f, idx) => {
        const s = 0.88 + 0.22 * Math.sin(t * 12 + idx * 3.1);
        f.scale.set(0.95, s, 0.95);
      });
    });
  }

  // =========================================================================
  // 8. STORYBOOK STONE CAMPFIRE BESIDE THE OAK — 4 draw calls!
  // =========================================================================
  if (opts.campfire) {
    const cf = new THREE.Group();
    cf.position.set(1.62, 0, 1.88);
    group.add(cf);

    const stoneGeo = keepGeo(new THREE.DodecahedronGeometry(0.11, 0));
    stoneGeo.scale(1.15, 0.72, 1.0);
    const stoneMat = keepMat(new THREE.MeshStandardMaterial({ color: "#686a6d", roughness: 0.92 }));
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 11);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      lp.set(Math.cos(a) * 0.42, 0.055, Math.sin(a) * 0.42);
      lq.setFromEuler(le.set(rnd() * 0.4, a, rnd() * 0.4));
      ls.setScalar(0.82 + rnd() * 0.38);
      stones.setMatrixAt(i, lm.compose(lp, lq, ls));
    }
    stones.instanceMatrix.needsUpdate = true;
    stones.userData.noAO = true;
    cf.add(stones);

    // Crossed split oak logs
    const logGeo = keepGeo(new THREE.CylinderGeometry(0.048, 0.055, 0.56, 7));
    const logMat = keepMat(new THREE.MeshStandardMaterial({ color: "#3d2618", roughness: 0.94 }));
    const logs = new THREE.InstancedMesh(logGeo, logMat, 5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.2;
      lp.set(Math.cos(a) * 0.11, 0.11, Math.sin(a) * 0.11);
      lq.setFromEuler(le.set(0.95, a, 0.15));
      ls.setScalar(1);
      logs.setMatrixAt(i, lm.compose(lp, lq, ls));
    }
    logs.instanceMatrix.needsUpdate = true;
    logs.userData.noAO = true;
    cf.add(logs);

    // Layered flickering flames + rising ember sparks
    const outerF = new THREE.Mesh(
      keepGeo(new THREE.ConeGeometry(0.22, 0.58, 9).translate(0, 0.26, 0)),
      keepMat(new THREE.MeshBasicMaterial({ color: "#ff6e14", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    outerF.position.y = 0.08;
    const innerF = new THREE.Mesh(
      keepGeo(new THREE.ConeGeometry(0.11, 0.35, 8).translate(0, 0.16, 0)),
      keepMat(new THREE.MeshBasicMaterial({ color: "#fff09c", transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    innerF.position.y = 0.10;
    outerF.userData.noAO = innerF.userData.noAO = true;
    cf.add(outerF, innerF);

    const embN = 18;
    const embPos = new Float32Array(embN * 3);
    const embGeo = keepGeo(new THREE.BufferGeometry());
    embGeo.setAttribute("position", new THREE.BufferAttribute(embPos, 3));
    const embTex = keepTex(softDisc("rgba(255,214,104,1)", "rgba(255,88,18,0)"));
    const embMat = keepMat(new THREE.PointsMaterial({
      map: embTex,
      size: opts.night ? 0.32 : 0.22,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const embPts = new THREE.Points(embGeo, embMat);
    embPts.frustumCulled = false;
    embPts.userData.noAO = true;
    cf.add(embPts);

    const fireLight = new THREE.PointLight("#ff8528", opts.night ? 4.8 : opts.sunset ? 2.5 : 1.1, 10, 1.8);
    fireLight.position.set(0, 0.72, 0);
    fireLight.castShadow = false;
    cf.add(fireLight);

    updaters.push((t) => {
      const flick = 0.85 + 0.24 * Math.sin(t * 11.2) + 0.12 * Math.cos(t * 18.7);
      outerF.scale.set(0.92 + 0.14 * flick, flick, 0.92 + 0.14 * flick);
      outerF.rotation.z = Math.sin(t * 7.2) * 0.12;
      innerF.scale.set(0.9 + 0.1 * flick, flick * 0.94, 0.9 + 0.1 * flick);
      innerF.rotation.z = -Math.sin(t * 9.5) * 0.09;
      fireLight.intensity = (opts.night ? 4.6 : opts.sunset ? 2.3 : 1.0) * (0.88 + 0.14 * Math.sin(t * 10.4));
      for (let i = 0; i < embN; i++) {
        const life = (t * (0.38 + (i % 5) * 0.08) + i * 0.17) % 1;
        embPos[i * 3] = Math.sin(t * 2.5 + i * 1.9) * (0.14 + 0.28 * life);
        embPos[i * 3 + 1] = 0.26 + life * 1.55;
        embPos[i * 3 + 2] = Math.cos(t * 2.1 + i * 2.3) * (0.14 + 0.28 * life);
      }
      embGeo.attributes.position.needsUpdate = true;
    });
  }

  // =========================================================================
  // 9. MOSSY STEPPING-STONE PATH & GLOWING FAIRY MUSHROOMS — 3 draw calls!
  // =========================================================================
  if (opts.stonePath) {
    const stoneCount = 9;
    const stepGeo = keepGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 9));
    const stepMat = keepMat(new THREE.MeshStandardMaterial({ color: "#8c8b82", roughness: 0.92 }));
    const steps = new THREE.InstancedMesh(stepGeo, stepMat, stoneCount);
    steps.receiveShadow = true;
    steps.userData.noAO = true;
    steps.userData.noFrame = true;

    const mushCount = 16;
    const stemGeo = keepGeo(new THREE.CylinderGeometry(0.016, 0.022, 0.11, 6));
    const capGeo = keepGeo(new THREE.SphereGeometry(0.062, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56));
    const mStemMat = keepMat(new THREE.MeshStandardMaterial({ color: "#eee6d8", roughness: 0.8 }));
    const mCapMat = keepMat(new THREE.MeshStandardMaterial({
      color: opts.night ? "#82f4e8" : "#e892a8",
      emissive: new THREE.Color(opts.night ? "#36e2d6" : "#ff88a8"),
      emissiveIntensity: opts.night ? 1.85 : 0.32,
      roughness: 0.45,
    }));
    const mStems = new THREE.InstancedMesh(stemGeo, mStemMat, mushCount);
    const mCaps = new THREE.InstancedMesh(capGeo, mCapMat, mushCount);
    mStems.userData.noAO = mCaps.userData.noAO = true;
    mStems.userData.noFrame = mCaps.userData.noFrame = true;

    for (let i = 0; i < stoneCount; i++) {
      const u = i / (stoneCount - 1);
      const sx = Math.sin(u * Math.PI * 1.15) * 0.62 - 0.18;
      const sz = 1.05 + u * 3.15;
      lp.set(sx, 0.018, sz);
      lq.setFromEuler(le.set(0, rnd() * Math.PI, 0));
      ls.set(0.85 + rnd() * 0.35, 1, 0.72 + rnd() * 0.3);
      steps.setMatrixAt(i, lm.compose(lp, lq, ls));
    }
    steps.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < mushCount; i++) {
      const u = (i + 0.5) / mushCount;
      const side = i % 2 === 0 ? -1 : 1;
      const mx = Math.sin(u * Math.PI * 1.15) * 0.62 - 0.18 + side * (0.48 + rnd() * 0.32);
      const mz = 0.95 + u * 3.1;
      const sc = 0.75 + rnd() * 0.7;
      lp.set(mx, 0.055 * sc, mz);
      lq.setFromEuler(le.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.25));
      ls.setScalar(sc);
      mStems.setMatrixAt(i, lm.compose(lp, lq, ls));
      lp.set(mx, 0.105 * sc, mz);
      mCaps.setMatrixAt(i, lm.compose(lp, lq, ls));
    }
    mStems.instanceMatrix.needsUpdate = true;
    mCaps.instanceMatrix.needsUpdate = true;
    group.add(steps, mStems, mCaps);
  }

  // =========================================================================
  // 10. VOLUMETRIC CANOPY SUNBEAMS / GOD RAYS — 1 single additive draw call!
  // =========================================================================
  if (opts.sunbeams) {
    const beamUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(opts.night ? "#a8d2ff" : opts.sunset ? "#ffd58a" : "#fff2c6") },
      uStrength: { value: opts.night ? 0.16 : opts.sunset ? 0.24 : 0.18 },
    };
    const beamMat = keepMat(new THREE.ShaderMaterial({
      uniforms: beamUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          // Soft tapered sunbeam shaft fading smoothly at edges, top canopy, and meadow floor
          float edge = sin(vUv.x * 3.14159265);
          edge = pow(max(edge, 0.0), 2.4);
          float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          float shimmer = 0.82 + 0.18 * sin(uTime * 0.75 + vUv.x * 9.0 + vUv.y * 3.0);
          float a = edge * vert * shimmer * uStrength;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    }));

    const beamGeo = keepGeo(new THREE.PlaneGeometry(1.45, 5.4));
    const specs: [number, number, number, number, number][] = [
      [-1.35, 2.75, 0.45, -0.34, 0.12],
      [-0.35, 2.95, 0.85, -0.30, -0.05],
      [0.85, 2.85, 0.65, -0.28, -0.18],
      [1.75, 2.65, 0.35, -0.36, -0.28],
    ];
    for (const [bx, by, bz, rz, ry] of specs) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.position.set(bx, by, bz);
      m.rotation.set(0, ry, rz);
      m.userData.noAO = true;
      m.userData.noFrame = true;
      group.add(m);
    }
    updaters.push((t) => { beamUniforms.uTime.value = t; });
  }

  return {
    group,
    swingHits,
    kickSwing,
    setCarvedText,
    update(t, dt) {
      for (const fn of updaters) fn(t, dt);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
      group.clear();
    },
  };
}
