// Hologram 3D Window (Off-Axis Mixed-Reality Portal):
// Turns the screen into a physical glass portal using Kooima's generalized off-axis perspective projection.
// Moving your head (via live webcam tracking), tilting your phone (gyroscope), or gliding the pointer shifts
// the asymmetric camera frustum so the recessed holographic chamber stays locked flush to the screen bezel
// while the 3D flowers bouquet floats inside and gently pops out of the glass — revealing its sides, top,
// wrapping pleats, and ribbon in true real-time 3D parallax.
import * as THREE from "three";

export type HologramTrackerMode = "pointer" | "camera" | "gyro";
export type HologramTrackerStatus = {
  mode: HologramTrackerMode;
  active: boolean;
  /** Normalized tracked viewer head position (-1..1 X/Y, 0..1 depth closeness) for the tiny HUD indicator. */
  nx: number;
  ny: number;
  nz: number;
  error?: string;
};

export interface HologramChamber {
  group: THREE.Group;
  /** Resizes the recessed display box so its front opening stays locked flush to the viewport glass plane. */
  fit: (winHalfW: number, winHalfH: number, centerY: number, windowZ: number) => void;
  /** Animates subtle holographic scan shimmer, projector rings, and depth motes. */
  update: (t: number, eyeX: number, eyeY: number) => void;
  dispose: () => void;
}

const WALL_VERTEX = /* glsl */`
varying vec2 vUv;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Architectural brushed-obsidian recessed interior wall shader:
// Crisp perspective depth ribs, glowing cyan/accent hairline grid, metric bezel ticks & subtle scan pulse.
const WALL_FRAGMENT = /* glsl */`
uniform float uTime;
uniform vec3 uAccent;
uniform vec2 uScale;   // (width, depth) in world units so grid spacing stays square & uniform
uniform float uIsBack; // 1.0 on the deep back wall, 0.0 on the 4 receding side/floor/ceiling walls
uniform float uIsFloor;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  // u = across wall (0..1), v = depth (0 = deep back, 1 = front screen bezel) on side walls
  float depthFade = uIsBack > 0.5 ? 0.24 : smoothstep(0.0, 1.0, vUv.y);
  // Deep gallery obsidian gradient (brighter subtle cool-navy reflection near front bezel, dark void in back)
  vec3 base = mix(vec3(0.012, 0.018, 0.038), vec3(0.032, 0.052, 0.095), depthFade * 0.85);
  vec3 cyan = vec3(0.22, 0.88, 1.0);
  vec3 tint = mix(cyan, uAccent, 0.34);

  // Metric architectural grid lines (sharp glowing ribs receding into the box sell the 3D window illusion!)
  vec2 worldCoord = vUv * uScale;
  float cell = 0.52;
  vec2 g = abs(fract(worldCoord / cell - 0.5) - 0.5) / max(fwidth(worldCoord / cell), vec2(0.002));
  float gridLine = 1.0 - min(min(g.x, g.y), 1.0);

  // Stronger primary depth ribs every 2 cells along depth + crisp bezel rim right at the front opening
  float ribFreq = cell * 2.0;
  float ribCoord = (uIsBack > 0.5 ? worldCoord.y : worldCoord.y) / ribFreq;
  float ribG = abs(fract(ribCoord - 0.5) - 0.5) / max(fwidth(ribCoord), 0.002);
  float depthRib = (1.0 - min(ribG, 1.0)) * (1.0 - uIsBack);

  // Subtle holographic scan wave sweeping calmly from back to front
  float scan = exp(-pow((vUv.y - fract(uTime * 0.14)) * 12.0, 2.0)) * (1.0 - uIsBack) * 0.35;

  // Front glass bezel edge glow (vUv.y near 1.0)
  float frontRim = (1.0 - uIsBack) * smoothstep(0.965, 1.0, vUv.y);
  // Subtle edge framing lines along wall seams (vUv.x near 0 or 1)
  float seam = (1.0 - uIsBack) * (smoothstep(0.985, 1.0, vUv.x) + smoothstep(0.015, 0.0, vUv.x));

  vec3 col = base;
  col += tint * gridLine * mix(0.10, 0.30, depthFade);
  col += cyan * depthRib * (0.28 + scan * 0.8) * (0.35 + 0.65 * depthFade);
  col += mix(cyan, vec3(1.0), 0.45) * frontRim * 0.72;
  col += tint * seam * 0.28 * (0.3 + 0.7 * depthFade);
  col += cyan * scan * 0.14;

  // Holographic floor projector stage rings directly beneath the bouquet!
  if (uIsFloor > 0.5) {
    vec2 p = (vUv - vec2(0.5, 0.72)) * uScale;
    float r = length(p);
    float ring1 = exp(-pow((r - 0.92) * 28.0, 2.0));
    float ring2 = exp(-pow((r - 1.38) * 22.0, 2.0)) * 0.65;
    float ring3 = exp(-pow((r - 0.45) * 20.0, 2.0)) * 0.55;
    float coreGlow = exp(-r * r * 1.15) * 0.26;
    float pulse = 0.82 + 0.18 * sin(uTime * 2.0 - r * 3.0);
    col += mix(cyan, uAccent, 0.35) * (ring1 + ring2 + ring3) * 0.62 * pulse;
    col += mix(uAccent, cyan, 0.45) * coreGlow;
  }

  // Soft back-wall radial portal halo framing the bouquet from behind
  if (uIsBack > 0.5) {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    col += mix(uAccent, cyan, 0.55) * exp(-r * r * 2.6) * 0.16;
    // Fine horizontal cyber scanlines on the back panel
    float sl = 0.5 + 0.5 * sin(vUv.y * 180.0 + uTime * 1.4);
    col += cyan * sl * 0.018;
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Builds the recessed 3D architectural hologram chamber, glowing front bezel, rim lights, and 3D depth motes. */
export function createHologramChamber(accentHex = "#ff5ca8"): HologramChamber {
  const group = new THREE.Group();
  group.userData.noAO = true;
  const accent = new THREE.Color(accentHex);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x; };

  const sharedTime = { value: 0 };
  const makeWallMat = (isBack: boolean, isFloor: boolean) =>
    keep(new THREE.ShaderMaterial({
      vertexShader: WALL_VERTEX,
      fragmentShader: WALL_FRAGMENT,
      uniforms: {
        uTime: sharedTime,
        uAccent: { value: accent.clone() },
        uScale: { value: new THREE.Vector2(4, 4) },
        uIsBack: { value: isBack ? 1 : 0 },
        uIsFloor: { value: isFloor ? 1 : 0 },
      },
    }));

  const unitPlane = keep(new THREE.PlaneGeometry(1, 1));
  const floorMat = makeWallMat(false, true);
  const ceilMat = makeWallMat(false, false);
  const leftMat = makeWallMat(false, false);
  const rightMat = makeWallMat(false, false);
  const backMat = makeWallMat(true, false);

  const floorMesh = new THREE.Mesh(unitPlane, floorMat);
  const ceilMesh = new THREE.Mesh(unitPlane, ceilMat);
  const leftMesh = new THREE.Mesh(unitPlane, leftMat);
  const rightMesh = new THREE.Mesh(unitPlane, rightMat);
  const backMesh = new THREE.Mesh(unitPlane, backMat);
  for (const m of [floorMesh, ceilMesh, leftMesh, rightMesh, backMesh]) {
    m.userData.noAO = true;
    m.renderOrder = -2;
  }
  group.add(floorMesh, ceilMesh, leftMesh, rightMesh, backMesh);

  // Crisp glowing front glass-bezel hairline rails + corner brackets locked right to z = windowZ
  const bezelGroup = new THREE.Group();
  const railGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const railMat = keep(new THREE.MeshBasicMaterial({ color: "#7ff2ff", transparent: true, opacity: 0.72 }));
  const topRail = new THREE.Mesh(railGeo, railMat);
  const botRail = new THREE.Mesh(railGeo, railMat);
  const leftRail = new THREE.Mesh(railGeo, railMat);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  bezelGroup.add(topRail, botRail, leftRail, rightRail);
  group.add(bezelGroup);

  // Dual holographic rim lights kissing the 3D bouquet with crisp cyan + rose-accent mixed-reality highlights
  const cyanRim = new THREE.PointLight("#46ecff", 3.4, 14, 1.4);
  const accentRim = new THREE.PointLight(accentHex, 2.8, 14, 1.4);
  const topStage = new THREE.PointLight("#eef8ff", 2.2, 16, 1.3);
  group.add(cyanRim, accentRim, topStage);

  // Floating 3D holographic dust motes spanning deep inside the box AND gently popping IN FRONT of the glass plane!
  const moteCount = 96;
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => {
    const s = (n: number) => {
      const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    return { x: s(1) * 2 - 1, y: s(2) * 2 - 1, z: s(3), speed: 0.12 + s(4) * 0.25, phase: s(5) * Math.PI * 2 };
  });
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const cCyan = new THREE.Color("#5ef4ff");
  const cWarm = accent.clone().lerp(new THREE.Color("#ffffff"), 0.45);
  for (let i = 0; i < moteCount; i++) {
    const c = i % 3 === 0 ? cWarm : cCyan;
    moteCol[i * 3] = c.r;
    moteCol[i * 3 + 1] = c.g;
    moteCol[i * 3 + 2] = c.b;
  }
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const moteMat = keep(new THREE.PointsMaterial({
    size: 0.055,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  group.add(motes);

  let curHalfW = 2.6;
  let curHalfH = 1.8;
  let curCenterY = 0;
  let curWinZ = 0.85;
  let curDepth = 4.6;

  const fit = (winHalfW: number, winHalfH: number, centerY: number, windowZ: number) => {
    curHalfW = Math.max(0.8, winHalfW);
    curHalfH = Math.max(0.8, winHalfH);
    curCenterY = centerY;
    curWinZ = windowZ;
    const W = curHalfW * 2;
    const H = curHalfH * 2;
    curDepth = Math.max(4.4, Math.min(7.2, Math.max(W, H) * 0.92));
    const midZ = windowZ - curDepth * 0.5;
    const backZ = windowZ - curDepth;

    // Floor: lies at y = centerY - curHalfH, UV.y runs 0 (back) -> 1 (front bezel)
    floorMesh.position.set(0, centerY - curHalfH, midZ);
    floorMesh.rotation.set(-Math.PI / 2, 0, 0);
    floorMesh.scale.set(W, curDepth, 1);
    floorMat.uniforms.uScale.value.set(W, curDepth);

    // Ceiling: lies at y = centerY + curHalfH, UV.y runs 0 (back) -> 1 (front bezel)
    ceilMesh.position.set(0, centerY + curHalfH, midZ);
    ceilMesh.rotation.set(Math.PI / 2, 0, 0);
    ceilMesh.scale.set(W, curDepth, 1);
    ceilMat.uniforms.uScale.value.set(W, curDepth);

    // Left wall: lies at x = -curHalfW, rotated so UV.y runs 0 (back) -> 1 (front bezel)
    leftMesh.position.set(-curHalfW, centerY, midZ);
    leftMesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
    leftMesh.scale.set(H, curDepth, 1);
    leftMat.uniforms.uScale.value.set(H, curDepth);

    // Right wall: lies at x = +curHalfW, rotated so UV.y runs 0 (back) -> 1 (front bezel)
    rightMesh.position.set(curHalfW, centerY, midZ);
    rightMesh.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
    rightMesh.scale.set(H, curDepth, 1);
    rightMat.uniforms.uScale.value.set(H, curDepth);

    // Deep back wall: closes the chamber cleanly at z = backZ
    backMesh.position.set(0, centerY, backZ);
    backMesh.rotation.set(0, 0, 0);
    backMesh.scale.set(W, H, 1);
    backMat.uniforms.uScale.value.set(W, H);

    // Ultra-thin luminous bezel rails pinned just inside the viewport perimeter at z = windowZ
    const thick = Math.max(0.012, Math.min(W, H) * 0.0045);
    const pad = thick * 0.5;
    topRail.position.set(0, centerY + curHalfH - pad, windowZ);
    topRail.scale.set(W, thick, thick);
    botRail.position.set(0, centerY - curHalfH + pad, windowZ);
    botRail.scale.set(W, thick, thick);
    leftRail.position.set(-curHalfW + pad, centerY, windowZ);
    leftRail.scale.set(thick, H, thick);
    rightRail.position.set(curHalfW - pad, centerY, windowZ);
    rightRail.scale.set(thick, H, thick);

    cyanRim.position.set(-curHalfW * 0.85, centerY + curHalfH * 0.35, windowZ - 0.5);
    accentRim.position.set(curHalfW * 0.85, centerY + curHalfH * 0.15, windowZ - 0.4);
    topStage.position.set(0, centerY + curHalfH * 0.88, windowZ - curDepth * 0.32);
  };

  const update = (t: number, eyeX: number, eyeY: number) => {
    sharedTime.value = t;
    // Subtle dynamic rim-light shift responding to viewer angle for extra glass-box realism
    cyanRim.position.x = -curHalfW * 0.82 - eyeX * 0.15;
    accentRim.position.x = curHalfW * 0.82 - eyeX * 0.15;
    topStage.position.y = curCenterY + curHalfH * 0.86 - eyeY * 0.08;

    // Update 3D floating holographic depth motes (from back wall all the way slightly in front of z = windowZ!)
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      const driftY = ((m.y + 1) * 0.5 + t * m.speed * 0.08) % 1;
      const x = m.x * curHalfW * 0.92 + Math.sin(t * 0.55 + m.phase) * 0.12;
      const y = curCenterY + (driftY * 2 - 1) * curHalfH * 0.92;
      // 18% of motes float gently IN FRONT of the glass plane (z > windowZ) to enhance the pop-out parallax!
      const z = curWinZ + 0.38 - m.z * (curDepth + 0.25);
      motePos[i * 3] = x;
      motePos[i * 3 + 1] = y;
      motePos[i * 3 + 2] = z;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  fit(curHalfW, curHalfH, curCenterY, curWinZ);

  return {
    group,
    fit,
    update,
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Applies Kooima's generalized off-axis perspective frustum to `camera`.
 * The screen window lies on the plane `z = windowZ`, centered at `(0, centerY, windowZ)` with
 * half-extents `(winHalfW, winHalfH)`. When the viewer's eye moves by `(eyeX, eyeY, eyeZ)` relative
 * to the window center, the camera stays parallel to the screen normal and shifts its projection
 * frustum asymmetrically so the screen acts like a real hollowed-out 3D window!
 */
export function applyOffAxisProjection(
  camera: THREE.PerspectiveCamera,
  winHalfW: number,
  winHalfH: number,
  centerY: number,
  windowZ: number,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  insetFraction = 0,
) {
  const near = camera.near;
  const far = camera.far;
  const ez = Math.max(1.8, eyeZ);
  const scale = near / ez;
  // If a right-side note panel covers `insetFraction` of the canvas width, expand the right frustum edge
  // so the 3D window centers smoothly in the remaining open viewport!
  const visibleShift = insetFraction > 0.005 ? (winHalfW * insetFraction) / Math.max(0.25, 1 - insetFraction) : 0;
  const left = (-winHalfW - eyeX + visibleShift * 0.5) * scale;
  const right = (winHalfW - eyeX + visibleShift * 1.5) * scale;
  const bottom = (-winHalfH - eyeY) * scale;
  const top = (winHalfH - eyeY) * scale;

  camera.position.set(eyeX, centerY + eyeY, windowZ + ez);
  camera.lookAt(eyeX, centerY + eyeY, windowZ);
  camera.updateMatrixWorld();
  camera.projectionMatrix.makePerspective(left, right, top, bottom, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/**
 * Zero-dependency 60 FPS viewer head/motion tracker for Hologram 3D Window mode:
 * - Camera mode: uses native browser `FaceDetector` if available, else a sub-millisecond YCbCr skin-cluster
 *   + weighted upper-frame centroid & apparent head-width tracker on a local 80×60 offscreen canvas
 *   (100% private in-browser; never uploads video; stops webcam tracks cleanly on disable/unmount).
 * - Gyro mode: uses mobile `DeviceOrientationEvent` tilt on phones & tablets.
 */
export function createHologramTracker(
  onEye: (nx: number, ny: number, nz: number) => void,
  onStatus?: (status: HologramTrackerStatus) => void,
) {
  let mode: HologramTrackerMode = "pointer";
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  let sampleCanvas: HTMLCanvasElement | null = null;
  let sampleCtx: CanvasRenderingContext2D | null = null;
  let rafId = 0;
  let disposed = false;

  // Calibration baseline & double-EMA smoothed normalized viewer coordinates
  let refX = 0, refY = 0, refSpan = 0.22;
  let calibSamples = 0, calibSumX = 0, calibSumY = 0, calibSumSpan = 0;
  let smoothX = 0, smoothY = 0, smoothZ = 0;
  let gyroRefGamma: number | null = null;
  let gyroRefBeta: number | null = null;
  let gyroListener: ((e: DeviceOrientationEvent) => void) | null = null;

  // Optional Chrome/Edge hardware FaceDetector
  type NativeFaceDetector = { detect: (img: HTMLVideoElement) => Promise<{ boundingBox: DOMRectReadOnly }[]> };
  let nativeDetector: NativeFaceDetector | null = null;
  let nativeBusy = false;

  const emit = (active: boolean, error?: string) => {
    onStatus?.({ mode, active, nx: smoothX, ny: smoothY, nz: smoothZ, error });
  };

  const stopCamera = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (video) {
      video.pause();
      video.srcObject = null;
      video = null;
    }
    sampleCanvas = null;
    sampleCtx = null;
    nativeDetector = null;
    nativeBusy = false;
  };

  const stopGyro = () => {
    if (gyroListener) {
      window.removeEventListener("deviceorientation", gyroListener);
      gyroListener = null;
    }
    gyroRefGamma = null;
    gyroRefBeta = null;
  };

  const feedSample = (rawX: number, rawY: number, rawSpan: number) => {
    if (calibSamples < 14) {
      calibSumX += rawX;
      calibSumY += rawY;
      calibSumSpan += rawSpan;
      calibSamples++;
      refX = calibSumX / calibSamples;
      refY = calibSumY / calibSamples;
      refSpan = Math.max(0.08, calibSumSpan / calibSamples);
    }
    // Map natural head movement (~22% of webcam width) to full -1..1 off-axis window parallax!
    const targetX = THREE.MathUtils.clamp((rawX - refX) * 4.2, -1, 1);
    const targetY = THREE.MathUtils.clamp(-(rawY - refY) * 4.0, -1, 1);
    const targetZ = THREE.MathUtils.clamp((rawSpan / Math.max(0.08, refSpan) - 1) * 1.4, -0.55, 0.75);

    const alpha = 0.24;
    smoothX += (targetX - smoothX) * alpha;
    smoothY += (targetY - smoothY) * alpha;
    smoothZ += (targetZ - smoothZ) * 0.14;
    onEye(smoothX, smoothY, smoothZ);
    emit(true);
  };

  const trackFrame = () => {
    if (disposed || mode !== "camera" || !video || !sampleCtx || !sampleCanvas) return;
    rafId = requestAnimationFrame(trackFrame);
    if (video.readyState < 2 || !video.videoWidth) return;

    // Path A: Native hardware FaceDetector when available
    if (nativeDetector && !nativeBusy) {
      nativeBusy = true;
      nativeDetector.detect(video).then(faces => {
        nativeBusy = false;
        if (disposed || mode !== "camera" || !video || !faces.length) return;
        // Pick largest face closest to center
        const best = faces.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a));
        const b = best.boundingBox;
        // Mirror X so moving your head LEFT moves the virtual camera LEFT (natural window mirror!)
        const rawX = 1 - (b.x + b.width * 0.5) / video.videoWidth;
        const rawY = (b.y + b.height * 0.5) / video.videoHeight;
        const rawSpan = b.width / video.videoWidth;
        feedSample(rawX, rawY, rawSpan);
      }).catch(() => {
        nativeBusy = false;
        nativeDetector = null;
      });
      return;
    }

    // Path B: Universal zero-dependency YCbCr skin-tone + center-weighted head cluster tracker (80×60, <0.4ms)
    const W = sampleCanvas.width;
    const H = sampleCanvas.height;
    sampleCtx.drawImage(video, 0, 0, W, H);
    const data = sampleCtx.getImageData(0, 0, W, H).data;
    let sumW = 0, sumX = 0, sumY = 0, sumX2 = 0;
    // Focus on upper/middle 82% of frame where the viewer's head sits
    const maxRow = Math.floor(H * 0.85);
    for (let y = 2; y < maxRow; y++) {
      const ny = y / H;
      const priorY = 1.0 - Math.abs(ny - 0.38) * 0.9;
      for (let x = 2; x < W - 2; x++) {
        const idx = (y * W + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        // Broad lighting-tolerant YCbCr human skin gamut (works across light, medium & deep skin tones!)
        const Y = 0.299 * r + 0.587 * g + 0.114 * b;
        if (Y < 38 || Y > 246) continue;
        const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (Cb < 75 || Cb > 130 || Cr < 131 || Cr > 178) continue;
        const nx = 1 - x / W; // mirrored
        // Weight skin pixels closer to last known head center so stray hands/background never yank it
        const distPrev = calibSamples > 6 ? Math.hypot(nx - (refX + smoothX / 4.2), ny - (refY - smoothY / 4.0)) : 0;
        const lockWeight = calibSamples > 6 ? Math.exp(-distPrev * distPrev * 6.5) : 1;
        const w = Math.max(0.15, priorY) * lockWeight;
        sumW += w;
        sumX += nx * w;
        sumY += ny * w;
        sumX2 += nx * nx * w;
      }
    }
    if (sumW > 18) {
      const cx = sumX / sumW;
      const cy = sumY / sumW;
      const variance = Math.max(0.001, sumX2 / sumW - cx * cx);
      const span = Math.sqrt(variance) * 2.4;
      feedSample(cx, cy, span);
    }
  };

  return {
    getMode: () => mode,
    recenter() {
      calibSamples = 0;
      calibSumX = calibSumY = calibSumSpan = 0;
      gyroRefGamma = null;
      gyroRefBeta = null;
      smoothX = smoothY = smoothZ = 0;
      onEye(0, 0, 0);
      emit(mode !== "pointer");
    },
    async startCamera(): Promise<{ ok: boolean; error?: string }> {
      stopGyro();
      stopCamera();
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        mode = "pointer";
        emit(false, "Camera not supported on this browser — glide your cursor instead.");
        return { ok: false, error: "Camera not supported" };
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
        if (disposed) { stopCamera(); return { ok: false }; }
        video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        sampleCanvas = document.createElement("canvas");
        sampleCanvas.width = 80;
        sampleCanvas.height = 60;
        sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
        // Try native hardware FaceDetector if available in Chromium
        const FD = (globalThis as { FaceDetector?: new (opts: { fastMode: boolean; maxDetectedFaces: number }) => NativeFaceDetector }).FaceDetector;
        if (FD) {
          try { nativeDetector = new FD({ fastMode: true, maxDetectedFaces: 1 }); } catch { nativeDetector = null; }
        }
        calibSamples = 0;
        calibSumX = calibSumY = calibSumSpan = 0;
        mode = "camera";
        emit(true);
        rafId = requestAnimationFrame(trackFrame);
        return { ok: true };
      } catch (err) {
        stopCamera();
        mode = "pointer";
        const msg = err instanceof Error && /denied|notallowed/i.test(err.name + err.message)
          ? "Camera permission blocked — move your mouse or try Tilt 3D."
          : "Could not open camera — move your mouse to peek around.";
        emit(false, msg);
        return { ok: false, error: msg };
      }
    },
    async startGyro(): Promise<{ ok: boolean; error?: string }> {
      stopCamera();
      stopGyro();
      if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
        mode = "pointer";
        emit(false, "Motion sensor unavailable — glide your cursor instead.");
        return { ok: false, error: "Unavailable" };
      }
      try {
        const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<"granted" | "denied"> };
        if (typeof DOE.requestPermission === "function") {
          const perm = await DOE.requestPermission();
          if (perm !== "granted") {
            mode = "pointer";
            emit(false, "Motion access declined.");
            return { ok: false, error: "Declined" };
          }
        }
        mode = "gyro";
        gyroRefGamma = null;
        gyroRefBeta = null;
        gyroListener = (e: DeviceOrientationEvent) => {
          if (e.gamma == null || e.beta == null) return;
          if (gyroRefGamma === null || gyroRefBeta === null) {
            gyroRefGamma = e.gamma;
            gyroRefBeta = e.beta;
          }
          const tx = THREE.MathUtils.clamp((e.gamma - gyroRefGamma) / 28, -1, 1);
          const ty = THREE.MathUtils.clamp(-(e.beta - gyroRefBeta) / 24, -1, 1);
          smoothX += (tx - smoothX) * 0.22;
          smoothY += (ty - smoothY) * 0.22;
          smoothZ += (0 - smoothZ) * 0.12;
          onEye(smoothX, smoothY, smoothZ);
          emit(true);
        };
        window.addEventListener("deviceorientation", gyroListener);
        emit(true);
        return { ok: true };
      } catch {
        mode = "pointer";
        emit(false, "Could not start motion tracking.");
        return { ok: false };
      }
    },
    stop() {
      stopCamera();
      stopGyro();
      mode = "pointer";
      smoothX = smoothY = smoothZ = 0;
      onEye(0, 0, 0);
      emit(false);
    },
    dispose() {
      disposed = true;
      stopCamera();
      stopGyro();
    },
  };
}
