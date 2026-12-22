// Real WebGPU Compute Shallow-Water + Rock-Diffraction + Foam-Advection PDE Solver
// inspired by Zicore/swash (`src/sim/water.wgsl` & `src/sim/surf.wgsl`).
// Runs asynchronously on `navigator.gpu` (`GPUDevice` + WGSL compute shaders) when supported,
// streaming a live 128x128 RGBA8 DataTexture (wave eta, swash depth, advected foam, sand wetness)
// into `swashBeach.ts` via zero-stall double-buffered async staging readback.
// Automatically returns `null` on non-WebGPU devices so `swashBeach.ts` falls back seamlessly to WebGL2!
import * as THREE from "three";
import { probeWebGPUComputeDevice, type MinimalGPUBuffer, type MinimalGPUDevice } from "./device-profile";

export const SWASH_SIM_GRID = 128;
export const SWASH_SIM_BOUNDS = {
  xMin: -16.0,
  xMax: 16.0,
  zMin: -20.0,
  zMax: 4.0,
} as const;

export interface SwashSimRockObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface SwashWebGPUSim {
  /** Live 128x128 RGBA8 texture: R=waveEtaOffset, G=waterDepth, B=advectedFoam, A=sandWetness. */
  texture: THREE.DataTexture;
  /** True once initial warm-up compute steps have populated the first texture frame. */
  hasFrame: boolean;
  /** Dispatches GPU compute physics substeps & non-blocking async staging readback. */
  step(simTime: number, dt: number): void;
  /** Releases all WebGPU buffers & Three.js DataTexture cleanly when leaving the beach. */
  dispose(): void;
}

// WebGPU BufferUsage & MapMode bitflags (spec constants so zero global GPU* polyfill is required).
const USAGE_MAP_READ = 0x0001;
const USAGE_COPY_SRC = 0x0004;
const USAGE_COPY_DST = 0x0008;
const USAGE_UNIFORM = 0x0040;
const USAGE_STORAGE = 0x0080;
const MAP_MODE_READ = 0x0001;

const SWASH_COMPUTE_WGSL = /* wgsl */ `
struct Params {
  time: f32,
  dt: f32,
  dx: f32,
  dz: f32,
  seaLevel: f32,
  gridSize: f32,
  pad0: f32,
  pad1: f32,
};

struct Cell {
  h: f32,
  u: f32,
  v: f32,
  foam: f32,
  wet: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> bedSolid: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> stateIn: array<Cell>;
@group(0) @binding(3) var<storage, read_write> stateOut: array<Cell>;
@group(0) @binding(4) var<storage, read_write> packedOut: array<u32>;

const N: i32 = 128;
const G_ACCEL: f32 = 9.2;

fn idx(ix: i32, iy: i32) -> i32 {
  let cx = clamp(ix, 0, N - 1);
  let cy = clamp(iy, 0, N - 1);
  return cy * N + cx;
}

fn sampleFoamBilinear(fx: f32, fy: f32) -> f32 {
  let x = clamp(fx, 0.0, f32(N - 2) + 0.999);
  let y = clamp(fy, 0.0, f32(N - 2) + 0.999);
  let x0 = i32(floor(x));
  let y0 = i32(floor(y));
  let tx = x - f32(x0);
  let ty = y - f32(y0);
  let f00 = stateIn[idx(x0, y0)].foam;
  let f10 = stateIn[idx(x0 + 1, y0)].foam;
  let f01 = stateIn[idx(x0, y0 + 1)].foam;
  let f11 = stateIn[idx(x0 + 1, y0 + 1)].foam;
  return mix(mix(f00, f10, tx), mix(f01, f11, tx), ty);
}

@compute @workgroup_size(8, 8, 1)
fn step_swash(@builtin(global_invocation_id) gid: vec3<u32>) {
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  if (ix >= N || iy >= N) {
    return;
  }

  let id = iy * N + ix;
  let bedInfo = bedSolid[id];
  let bed = bedInfo.x;
  let solid = bedInfo.y;
  let rockDist = bedInfo.z;
  let shoreDist = bedInfo.w;
  let cur = stateIn[id];

  // 1. Offshore wave generator along the seaward edge (iy <= 1): multi-frequency Swash swells + shoaling surf sets.
  if (iy <= 1) {
    let wx = -16.0 + (f32(ix) + 0.5) / f32(N) * 32.0;
    let t = params.time;
    let ph1 = wx * 0.095 - t * 1.12;
    let ph2 = -wx * 0.17 - t * 1.48 + 1.3;
    let setEnv = 0.68 + 0.32 * sin(t * 0.24 + wx * 0.07);
    let eta = params.seaLevel + (sin(ph1) * 0.115 + sin(ph2) * 0.052) * setEnv;
    let hNew = max(0.0, eta - bed);
    let vIn = (0.48 + 0.42 * sin(ph1) * setEnv) * clamp(hNew * 1.6, 0.0, 1.0);
    var outCell: Cell;
    outCell.h = hNew;
    outCell.u = 0.04 * cos(ph2);
    outCell.v = vIn;
    outCell.foam = cur.foam * 0.94;
    outCell.wet = 1.0;
    outCell.pad0 = 0.0;
    outCell.pad1 = 0.0;
    outCell.pad2 = 0.0;
    stateOut[id] = outCell;
    return;
  }

  // 2. Solid coastal granite boulders: zero water depth inside rock footprint, keeping rock base saturated.
  if (solid > 0.5) {
    var outCell: Cell;
    outCell.h = 0.0;
    outCell.u = 0.0;
    outCell.v = 0.0;
    outCell.foam = 0.0;
    outCell.wet = 1.0;
    outCell.pad0 = 0.0;
    outCell.pad1 = 0.0;
    outCell.pad2 = 0.0;
    stateOut[id] = outCell;
    return;
  }

  let idL = idx(ix - 1, iy);
  let idR = idx(ix + 1, iy);
  let idD = idx(ix, iy - 1);
  let idU = idx(ix, iy + 1);

  let bL = bedSolid[idL];
  let bR = bedSolid[idR];
  let bD = bedSolid[idD];
  let bU = bedSolid[idU];

  let cL = stateIn[idL];
  let cR = stateIn[idR];
  let cD = stateIn[idD];
  let cU = stateIn[idU];

  let etaC = bed + cur.h;
  // Neumann no-flux reflection against coastal boulders so waves physically diffract & wrap around rocks!
  let etaL = select(bL.x + cL.h, etaC, bL.y > 0.5);
  let etaR = select(bR.x + cR.h, etaC, bR.y > 0.5);
  let etaD = select(bD.x + cD.h, etaC, bD.y > 0.5);
  let etaU = select(bU.x + cU.h, etaC, bU.y > 0.5);

  let uL = select(cL.u, -cur.u * 0.55, bL.y > 0.5);
  let uR = select(cR.u, -cur.u * 0.55, bR.y > 0.5);
  let vD = select(cD.v, -cur.v * 0.55, bD.y > 0.5);
  let vU = select(cU.v, -cur.v * 0.55, bU.y > 0.5);

  let hL = select(cL.h, cur.h, bL.y > 0.5);
  let hR = select(cR.h, cur.h, bR.y > 0.5);
  let hD = select(cD.h, cur.h, bD.y > 0.5);
  let hU = select(cU.h, cur.h, bU.y > 0.5);

  // Lax-Friedrichs stabilized depth & momentum integration (unconditionally smooth, zero checkerboard artifacts).
  let dt = params.dt;
  let inv2Dx = 0.5 / params.dx;
  let inv2Dz = 0.5 / params.dz;

  let hAvg = 0.25 * (hL + hR + hD + hU);
  let uAvg = 0.25 * (uL + uR + cD.u + cU.u);
  let vAvg = 0.25 * (cL.v + cR.v + vD + vU);

  let fluxX = (hR * uR - hL * uL) * inv2Dx;
  let fluxZ = (hU * vU - hD * vD) * inv2Dz;
  var hNew = mix(cur.h, hAvg, 0.055) - dt * (fluxX + fluxZ);
  hNew = clamp(hNew, 0.0, 2.5);

  // Subtle upper-beach dry sponge near +z border so waves never reflect artificially off the dry back edge.
  if (iy >= N - 3) {
    hNew = 0.0;
  }

  var uNew = 0.0;
  var vNew = 0.0;
  if (hNew > 0.003) {
    let gradX = (etaR - etaL) * inv2Dx;
    let gradZ = (etaU - etaD) * inv2Dz;
    // Slight realistic gravity acceleration + bottom friction scaling up on thin swash sheets.
    let drag = exp(-dt * (0.48 + 0.16 / max(hNew, 0.025)));
    uNew = (mix(cur.u, uAvg, 0.06) - dt * G_ACCEL * gradX) * drag;
    vNew = (mix(cur.v, vAvg, 0.06) - dt * G_ACCEL * gradZ) * drag;
    // Damp tangential velocity gently on lateral boundaries.
    if (ix <= 1 || ix >= N - 2) {
      uNew *= 0.6;
    }
    uNew = clamp(uNew, -3.2, 3.2);
    vNew = clamp(vNew, -3.2, 3.2);
  }

  // Semi-Lagrangian foam advection along water velocity + fresh foam generation at breaking bore fronts & rock impacts!
  let backX = f32(ix) - (uNew * dt) / params.dx;
  let backY = f32(iy) - (vNew * dt) / params.dz;
  var foamNew = sampleFoamBilinear(backX, backY) * exp(-dt * 0.24);

  let divV = (uR - uL) * inv2Dx + (vU - vD) * inv2Dz;
  let speed = sqrt(uNew * uNew + vNew * vNew);
  // 1) Breaking surf bore compression generates crisp foam lines in the surf zone.
  if (hNew > 0.015 && hNew < 0.62 && divV < -0.40 && shoreDist > -1.2 && shoreDist < 11.5) {
    foamNew += clamp((-divV - 0.40) * 0.36 * dt * 5.0, 0.0, 0.35);
  }
  // 2) Surf impacting coastal boulders creates soft wispy turbulent foam wakes (never solid white rings!).
  if (rockDist < 0.55 && hNew > 0.015 && speed > 0.24) {
    let nearRock = 1.0 - clamp(rockDist / 0.55, 0.0, 1.0);
    foamNew += nearRock * nearRock * clamp(speed * 0.45, 0.0, 0.85) * dt * 0.95;
  }
  // Thin receding swash leaves delicate lingering foam trails that dissolve cleanly as water dries.
  if (hNew < 0.004) {
    foamNew *= exp(-dt * 1.4);
  }
  foamNew = clamp(foamNew, 0.0, 1.25);

  // Authentic draining wet-sand mirror film hysteresis: saturates immediately under swash, drains slowly over ~16s.
  var wetNew = cur.wet;
  if (hNew > 0.008) {
    wetNew = 1.0;
  } else {
    wetNew = max(0.0, wetNew - dt * 0.06);
  }

  var outCell: Cell;
  outCell.h = hNew;
  outCell.u = uNew;
  outCell.v = vNew;
  outCell.foam = foamNew;
  outCell.wet = wetNew;
  outCell.pad0 = 0.0;
  outCell.pad1 = 0.0;
  outCell.pad2 = 0.0;
  stateOut[id] = outCell;
}

@compute @workgroup_size(8, 8, 1)
fn pack_rgba8(@builtin(global_invocation_id) gid: vec3<u32>) {
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  if (ix >= N || iy >= N) {
    return;
  }
  let id = iy * N + ix;
  let bedInfo = bedSolid[id];
  let c = stateOut[id];

  // Encode wave elevation offset around rest sea level into R (neutral 0.5 -> +/- 0.35m).
  let restH = max(0.0, params.seaLevel - bedInfo.x);
  let etaOff = select(c.h - restH, 0.0, bedInfo.y > 0.5);
  let r = u32(clamp(etaOff * 1.42 + 0.5, 0.0, 1.0) * 255.0 + 0.5);
  let g = u32(clamp(c.h * 1.55, 0.0, 1.0) * 255.0 + 0.5);
  let b = u32(clamp(c.foam * 0.68, 0.0, 1.0) * 255.0 + 0.5);
  let a = u32(clamp(c.wet, 0.0, 1.0) * 255.0 + 0.5);

  // Little-endian RGBA8 packed u32 matching Three.js Uint8Array RGBAFormat layout.
  packedOut[id] = r | (g << 8u) | (b << 16u) | (a << 24u);
}
`;

/**
 * Creates a real hardware WebGPU Compute Swash shallow-water + boulder-diffraction + foam-advection simulator.
 * Returns `null` cleanly on any device where WebGPU is unavailable or disabled (`?gpu=webgl`), so `swashBeach.ts`
 * falls back automatically to its analytical WebGL2 wave solver with zero errors.
 */
export async function createSwashWebGPUSim(
  bedHeightFn: (x: number, z: number) => number,
  shoreCurveFn: (x: number) => number,
  rocks: SwashSimRockObstacle[],
): Promise<SwashWebGPUSim | null> {
  const device: MinimalGPUDevice | null = await probeWebGPUComputeDevice();
  if (!device) return null;

  const N = SWASH_SIM_GRID;
  const cells = N * N;
  const dx = (SWASH_SIM_BOUNDS.xMax - SWASH_SIM_BOUNDS.xMin) / N;
  const dz = (SWASH_SIM_BOUNDS.zMax - SWASH_SIM_BOUNDS.zMin) / N;
  const seaLevel = -0.145;

  // Build static bed & coastal boulder solid-obstacle field once on CPU.
  const bedSolidData = new Float32Array(cells * 4);
  const initStateData = new Float32Array(cells * 8);

  for (let iy = 0; iy < N; iy++) {
    const z = SWASH_SIM_BOUNDS.zMin + (iy + 0.5) * dz;
    for (let ix = 0; ix < N; ix++) {
      const x = SWASH_SIM_BOUNDS.xMin + (ix + 0.5) * dx;
      const id = iy * N + ix;
      const bed = bedHeightFn(x, z);
      const shoreDist = shoreCurveFn(x) - z;

      let minRockDist = 99.0;
      for (let r = 0; r < rocks.length; r++) {
        const rk = rocks[r];
        const d = Math.hypot(x - rk.x, z - rk.z) - rk.radius;
        if (d < minRockDist) minRockDist = d;
      }
      const solid = minRockDist < 0.0 ? 1.0 : 0.0;

      bedSolidData[id * 4 + 0] = bed;
      bedSolidData[id * 4 + 1] = solid;
      bedSolidData[id * 4 + 2] = Math.max(0.0, minRockDist);
      bedSolidData[id * 4 + 3] = shoreDist;

      // Initial rest water state (calm sea up to seaLevel, dry upper beach).
      const h0 = solid > 0.5 ? 0.0 : Math.max(0.0, seaLevel - bed);
      initStateData[id * 8 + 0] = h0;
      initStateData[id * 8 + 1] = 0.0;
      initStateData[id * 8 + 2] = 0.0;
      initStateData[id * 8 + 3] = 0.0;
      initStateData[id * 8 + 4] = h0 > 0.005 || shoreDist > -0.8 ? 1.0 : 0.0;
    }
  }

  let disposed = false;
  const createdBuffers: MinimalGPUBuffer[] = [];

  try {
    device.pushErrorScope?.("validation");

    const shaderModule = device.createShaderModule({
      label: "swash-shallow-water-compute",
      code: SWASH_COMPUTE_WGSL,
    });

    const stepPipeline = device.createComputePipeline({
      label: "swash-step-pipeline",
      layout: "auto",
      compute: { module: shaderModule, entryPoint: "step_swash" },
    });

    const packPipeline = device.createComputePipeline({
      label: "swash-pack-pipeline",
      layout: "auto",
      compute: { module: shaderModule, entryPoint: "pack_rgba8" },
    });

    const paramsBuf = device.createBuffer({
      label: "swash-params",
      size: 32,
      usage: USAGE_UNIFORM | USAGE_COPY_DST,
    });
    const bedBuf = device.createBuffer({
      label: "swash-bed-solid",
      size: bedSolidData.byteLength,
      usage: USAGE_STORAGE | USAGE_COPY_DST,
    });
    const stateBufA = device.createBuffer({
      label: "swash-state-a",
      size: initStateData.byteLength,
      usage: USAGE_STORAGE | USAGE_COPY_DST,
    });
    const stateBufB = device.createBuffer({
      label: "swash-state-b",
      size: initStateData.byteLength,
      usage: USAGE_STORAGE | USAGE_COPY_DST,
    });
    const packedBytes = cells * 4;
    const packedBuf = device.createBuffer({
      label: "swash-packed-rgba8",
      size: packedBytes,
      usage: USAGE_STORAGE | USAGE_COPY_SRC,
    });
    // Double-buffered MAP_READ staging ring so async readback NEVER blocks rendering!
    const staging = [
      device.createBuffer({ label: "swash-stage-0", size: packedBytes, usage: USAGE_MAP_READ | USAGE_COPY_DST }),
      device.createBuffer({ label: "swash-stage-1", size: packedBytes, usage: USAGE_MAP_READ | USAGE_COPY_DST }),
    ];
    createdBuffers.push(paramsBuf, bedBuf, stateBufA, stateBufB, packedBuf, staging[0], staging[1]);

    device.queue.writeBuffer(bedBuf, 0, bedSolidData);
    device.queue.writeBuffer(stateBufA, 0, initStateData);
    device.queue.writeBuffer(stateBufB, 0, initStateData);

    // Build bind groups for ping-pong A->B and B->A plus pack passes.
    const getLayout = (p: unknown) => (p as { getBindGroupLayout(i: number): unknown }).getBindGroupLayout(0);
    const stepLayout = getLayout(stepPipeline);
    const packLayout = getLayout(packPipeline);

    const stepBgAB = device.createBindGroup({
      layout: stepLayout,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: bedBuf } },
        { binding: 2, resource: { buffer: stateBufA } },
        { binding: 3, resource: { buffer: stateBufB } },
      ],
    });
    const stepBgBA = device.createBindGroup({
      layout: stepLayout,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: bedBuf } },
        { binding: 2, resource: { buffer: stateBufB } },
        { binding: 3, resource: { buffer: stateBufA } },
      ],
    });
    const packBgB = device.createBindGroup({
      layout: packLayout,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: bedBuf } },
        { binding: 3, resource: { buffer: stateBufB } },
        { binding: 4, resource: { buffer: packedBuf } },
      ],
    });
    const packBgA = device.createBindGroup({
      layout: packLayout,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: bedBuf } },
        { binding: 3, resource: { buffer: stateBufA } },
        { binding: 4, resource: { buffer: packedBuf } },
      ],
    });

    const validationErr = device.popErrorScope ? await device.popErrorScope() : null;
    if (validationErr) {
      console.warn("Swash WebGPU compute validation fallback to WebGL2:", validationErr.message);
      for (const b of createdBuffers) b.destroy();
      return null;
    }

    const texBytes = new Uint8Array(packedBytes);
    // Neutral initial fill (R=128 zero offset, G=0, B=0, A=0) until first GPU readback resolves.
    for (let i = 0; i < packedBytes; i += 4) texBytes[i] = 128;

    const texture = new THREE.DataTexture(texBytes, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;

    const paramsData = new Float32Array([0, 1 / 90, dx, dz, seaLevel, N, 0, 0]);
    const wg = N / 8;
    let ping = 0; // 0 => read A write B; 1 => read B write A
    let simClock = 0;
    const inFlight = [false, false];
    let stageIdx = 0;

    const sim: SwashWebGPUSim = {
      texture,
      hasFrame: false,
      step(simTime: number, dt: number) {
        if (disposed) return;
        const clampedDt = Math.min(0.036, Math.max(0.008, dt));
        const substeps = 2;
        const subDt = clampedDt / substeps;

        // Dispatch physics substeps + RGBA8 pack in one GPU command buffer.
        paramsData[0] = simTime;
        paramsData[1] = subDt;
        device.queue.writeBuffer(paramsBuf, 0, paramsData);
        const encoder = device.createCommandEncoder({ label: "swash-step-enc" });
        for (let s = 0; s < substeps; s++) {
          const pass = encoder.beginComputePass();
          pass.setPipeline(stepPipeline);
          pass.setBindGroup(0, ping === 0 ? stepBgAB : stepBgBA);
          pass.dispatchWorkgroups(wg, wg, 1);
          pass.end();
          ping = 1 - ping;
        }

        const packPass = encoder.beginComputePass();
        packPass.setPipeline(packPipeline);
        packPass.setBindGroup(0, ping === 1 ? packBgB : packBgA);
        packPass.dispatchWorkgroups(wg, wg, 1);
        packPass.end();

        // Non-blocking double-buffered async staging readback (skips cleanly if both slots busy).
        const slot = stageIdx;
        let queuedRead = false;
        if (!inFlight[slot]) {
          encoder.copyBufferToBuffer(packedBuf, 0, staging[slot], 0, packedBytes);
          inFlight[slot] = true;
          stageIdx = 1 - slot;
          queuedRead = true;
        }

        device.queue.submit([encoder.finish()]);

        if (queuedRead) {
          staging[slot]
            .mapAsync(MAP_MODE_READ, 0, packedBytes)
            .then(() => {
              if (disposed) {
                try { staging[slot].unmap(); } catch { /* ignore */ }
                inFlight[slot] = false;
                return;
              }
              const mapped = new Uint8Array(staging[slot].getMappedRange(0, packedBytes));
              texBytes.set(mapped);
              staging[slot].unmap();
              inFlight[slot] = false;
              sim.hasFrame = true;
              texture.needsUpdate = true;
            })
            .catch(() => {
              inFlight[slot] = false;
            });
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        texture.dispose();
        for (const b of createdBuffers) {
          try { b.destroy(); } catch { /* ignore */ }
        }
      },
    };

    // Fast GPU warm-up (18 batches x 5 steps = 90 substeps in ~3ms) so the very first frame has developed waves & rock wakes!
    const warmDt = 0.022;
    paramsData[1] = warmDt;
    for (let batch = 0; batch < 18; batch++) {
      simClock = batch * 5 * warmDt;
      paramsData[0] = simClock;
      device.queue.writeBuffer(paramsBuf, 0, paramsData);
      const batchEnc = device.createCommandEncoder({ label: "swash-warmup-batch" });
      for (let s = 0; s < 5; s++) {
        const pass = batchEnc.beginComputePass();
        pass.setPipeline(stepPipeline);
        pass.setBindGroup(0, ping === 0 ? stepBgAB : stepBgBA);
        pass.dispatchWorkgroups(wg, wg, 1);
        pass.end();
        ping = 1 - ping;
      }
      if (batch === 17) {
        const warmPack = batchEnc.beginComputePass();
        warmPack.setPipeline(packPipeline);
        warmPack.setBindGroup(0, ping === 1 ? packBgB : packBgA);
        warmPack.dispatchWorkgroups(wg, wg, 1);
        warmPack.end();
        batchEnc.copyBufferToBuffer(packedBuf, 0, staging[0], 0, packedBytes);
        inFlight[0] = true;
        stageIdx = 1;
      }
      device.queue.submit([batchEnc.finish()]);
    }

    await staging[0].mapAsync(MAP_MODE_READ, 0, packedBytes);
    if (!disposed) {
      const mapped = new Uint8Array(staging[0].getMappedRange(0, packedBytes));
      texBytes.set(mapped);
      staging[0].unmap();
      inFlight[0] = false;
      sim.hasFrame = true;
      texture.needsUpdate = true;
    } else {
      try { staging[0].unmap(); } catch { /* ignore */ }
      inFlight[0] = false;
    }

    return sim;
  } catch {
    for (const b of createdBuffers) {
      try { b.destroy(); } catch { /* ignore */ }
    }
    return null;
  }
}
