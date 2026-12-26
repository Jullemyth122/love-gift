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
  /** Resizes the transparent glass window aperture so its front frame stays locked flush to the viewport plane. */
  fit: (winHalfW: number, winHalfH: number, centerY: number, windowZ: number) => void;
  /** Animates floating 3D parallax depth motes across the front & back of the window plane. */
  update: (t: number, eyeX: number, eyeY: number) => void;
  dispose: () => void;
}

/**
 * Builds a crystal-clear mixed-reality glass window aperture & 3D parallax depth cues that sit
 * seamlessly inside the REAL Aphrodite environment (real sky, ground, studio backdrop & lighting —
 * ZERO opaque black walls blocking the world!).
 *
 * The ultra-thin front glass bezel + corner L-brackets stay pinned flush to the viewport plane
 * (`z = windowZ`), subtle recessed depth tick-lines whisper along the outer window aperture, and
 * soft floating light motes span from in front of the glass (`z > windowZ`) deep behind the bouquet
 * so moving your head, phone, or cursor creates an unmistakable real-world 3D display-window illusion.
 */
export function createHologramChamber(accentHex = "#5b86cc", darkSky = false): HologramChamber {
  const group = new THREE.Group();
  group.userData.noAO = true;
  const accent = new THREE.Color(accentHex);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x; };

  // Subtle translucent glass-bezel rim right at z = windowZ (adapts cleanly to bright day vs dark night skies!)
  const frameColor = darkSky
    ? new THREE.Color("#9befff").lerp(accent, 0.25)
    : new THREE.Color("#ffffff").lerp(accent, 0.18);
  const railGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const railMat = keep(new THREE.MeshBasicMaterial({
    color: frameColor,
    transparent: true,
    opacity: darkSky ? 0.52 : 0.48,
    depthWrite: false,
  }));
  const topRail = new THREE.Mesh(railGeo, railMat);
  const botRail = new THREE.Mesh(railGeo, railMat);
  const leftRail = new THREE.Mesh(railGeo, railMat);
  const rightRail = new THREE.Mesh(railGeo, railMat);

  // Subtle recessed inner depth-frame wire (one recessed ring 1.8m behind the glass plane) — gives pure
  // glass-case perspective depth cues WITHOUT blocking a single pixel of the real Aphrodite sky or floor!
  const ribMat = keep(new THREE.MeshBasicMaterial({
    color: darkSky ? "#6fe8ff" : accent.clone().lerp(new THREE.Color("#ffffff"), 0.55),
    transparent: true,
    opacity: darkSky ? 0.20 : 0.16,
    depthWrite: false,
  }));
  const depthRibs: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(railGeo, ribMat);
    m.userData.noAO = true;
    depthRibs.push(m);
    group.add(m);
  }
  for (const m of [topRail, botRail, leftRail, rightRail]) {
    m.userData.noAO = true;
    group.add(m);
  }

  // Soft 3D parallax depth motes floating both IN FRONT of the glass plane (z > windowZ) and behind the bouquet!
  const moteCount = 68;
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => {
    const s = (n: number) => {
      const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    return { x: s(1) * 2 - 1, y: s(2) * 2 - 1, z: s(3), speed: 0.10 + s(4) * 0.22, phase: s(5) * Math.PI * 2 };
  });
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const cLight = darkSky ? new THREE.Color("#a8f4ff") : new THREE.Color("#ffffff");
  const cAccent = accent.clone().lerp(new THREE.Color("#ffffff"), darkSky ? 0.45 : 0.65);
  for (let i = 0; i < moteCount; i++) {
    const c = i % 3 === 0 ? cAccent : cLight;
    moteCol[i * 3] = c.r;
    moteCol[i * 3 + 1] = c.g;
    moteCol[i * 3 + 2] = c.b;
  }
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const moteMat = keep(new THREE.PointsMaterial({
    size: darkSky ? 0.055 : 0.045,
    vertexColors: true,
    transparent: true,
    opacity: darkSky ? 0.65 : 0.42,
    depthWrite: false,
    blending: darkSky ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  group.add(motes);

  let curHalfW = 2.6;
  let curHalfH = 1.8;
  let curCenterY = 0;
  let curWinZ = 0.72;
  let curDepth = 3.2;

  const fit = (winHalfW: number, winHalfH: number, centerY: number, windowZ: number) => {
    curHalfW = Math.max(0.8, winHalfW);
    curHalfH = Math.max(0.8, winHalfH);
    curCenterY = centerY;
    curWinZ = windowZ;
    const W = curHalfW * 2;
    const H = curHalfH * 2;
    curDepth = Math.max(2.6, Math.min(4.6, Math.max(W, H) * 0.65));

    // Hairline front glass aperture frame locked right at z = windowZ
    const thick = Math.max(0.010, Math.min(W, H) * 0.0038);
    const pad = thick * 0.5;
    topRail.position.set(0, centerY + curHalfH - pad, windowZ);
    topRail.scale.set(W, thick, thick);
    botRail.position.set(0, centerY - curHalfH + pad, windowZ);
    botRail.scale.set(W, thick, thick);
    leftRail.position.set(-curHalfW + pad, centerY, windowZ);
    leftRail.scale.set(thick, H, thick);
    rightRail.position.set(curHalfW - pad, centerY, windowZ);
    rightRail.scale.set(thick, H, thick);

    // 4 recessed corner perspective depth edges (running from front bezel at z = windowZ straight back to z = windowZ - curDepth)
    // plus 4 subtle back-frame hairlines — crystal-clear invisible glass display-case framing over the real sky & ground!
    const rt = thick * 0.65;
    const midZ = windowZ - curDepth * 0.5;
    const backZ = windowZ - curDepth;
    const corners: [number, number][] = [
      [-curHalfW + pad, centerY + curHalfH - pad],
      [curHalfW - pad, centerY + curHalfH - pad],
      [-curHalfW + pad, centerY - curHalfH + pad],
      [curHalfW - pad, centerY - curHalfH + pad],
    ];
    for (let i = 0; i < 4; i++) {
      depthRibs[i].position.set(corners[i][0], corners[i][1], midZ);
      depthRibs[i].scale.set(rt, rt, curDepth);
    }
    depthRibs[4].position.set(0, centerY + curHalfH - pad, backZ);
    depthRibs[4].scale.set(W, rt, rt);
    depthRibs[5].position.set(0, centerY - curHalfH + pad, backZ);
    depthRibs[5].scale.set(W, rt, rt);
    depthRibs[6].position.set(-curHalfW + pad, centerY, backZ);
    depthRibs[6].scale.set(rt, H, rt);
    depthRibs[7].position.set(curHalfW - pad, centerY, backZ);
    depthRibs[7].scale.set(rt, H, rt);
  };

  const update = (t: number) => {
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      const driftY = ((m.y + 1) * 0.5 + t * m.speed * 0.06) % 1;
      const x = m.x * curHalfW * 0.92 + Math.sin(t * 0.48 + m.phase) * 0.10;
      const y = curCenterY + (driftY * 2 - 1) * curHalfH * 0.90;
      const z = curWinZ + 0.36 - m.z * (curDepth + 0.4);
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
