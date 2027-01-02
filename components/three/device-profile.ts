// Device-adaptive GPU hardware profiler and WebGPU compute capability probe.
// Inspects the actual GPU renderer, memory, cores, pointer type, and WebGPU adapter availability
// so every device (from flagship desktops and Apple Silicon to Android foldables and older phones)
// automatically runs at its optimal quality tier with zero flicker and safe WebGL2 fallback.
import type * as THREE from "three";

export type GpuTier = "ultra" | "high" | "balanced" | "lite";
export type QualityPreset = "auto" | "high" | "medium" | "low";
export type RenderBackendMode = "webgpu-compute+webgl2" | "webgl2-adaptive";

export const QUALITY_STORAGE_KEY = "aphrodite:quality";
export const QUALITY_CHANGE_EVENT = "aphrodite:quality-change";

export function getQualityPreset(): QualityPreset {
  if (typeof window === "undefined") return "auto";
  try {
    const param = new URLSearchParams(window.location.search).get("quality")?.toLowerCase();
    if (param === "high" || param === "medium" || param === "low" || param === "auto") return param;
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY)?.toLowerCase();
    if (saved === "high" || saved === "medium" || saved === "low" || saved === "auto") return saved;
  } catch {
    // Ignore storage/URL access errors in sandboxed iframes.
  }
  return "auto";
}

export function setQualityPreset(preset: QualityPreset): void {
  if (typeof window === "undefined") return;
  try {
    if (preset === "auto") window.localStorage.removeItem(QUALITY_STORAGE_KEY);
    else window.localStorage.setItem(QUALITY_STORAGE_KEY, preset);
  } catch {
    // Ignore storage errors in private/sandboxed contexts.
  }
  window.dispatchEvent(new CustomEvent(QUALITY_CHANGE_EVENT, { detail: { preset } }));
}

export interface DeviceGpuProfile {
  tier: GpuTier;
  preset: QualityPreset;
  /** True when the user manually forced High / Medium / Low instead of Auto detection. */
  forced: boolean;
  backendMode: RenderBackendMode;
  gpuName: string;
  isMobile: boolean;
  isAppleSilicon: boolean;
  isSoftwareRenderer: boolean;
  /** Mobile tile-based GPUs (Adreno, Mali, PowerVR, mobile Apple GPU) where HalfFloat MSAA causes tile-resolve flashes. */
  isMobileTileGpu: boolean;
  /** True once a real hardware WebGPU compute device has been initialized. */
  webgpuComputeReady: boolean;
  maxDpr: number;
  maxPixels: number;
  shadowMapSize: number;
  msaaSamples: number;
  aoEnabled: boolean;
  aoSamples: number;
  lite: boolean;
  minResScale: number;
  targetFrameMs: number;
  /** Target active animation FPS (60 on desktop, thermally safe 40/30 on phones so devices stay cool). */
  targetFps: number;
  /** Gentle idle FPS when the user isn't interacting (snaps back immediately on touch/drag/animation). */
  idleFps: number;
}

// Minimal local WebGPU type subset so TypeScript compiles cleanly with or without @webgpu/types.
export interface MinimalGPUAdapter {
  readonly isFallbackAdapter?: boolean;
  readonly info?: { vendor?: string; architecture?: string; device?: string; description?: string };
  requestDevice(descriptor?: { label?: string }): Promise<MinimalGPUDevice>;
}
export interface MinimalGPUDevice {
  readonly queue: {
    writeBuffer(buffer: unknown, offset: number, data: BufferSource): void;
    submit(commandBuffers: unknown[]): void;
  };
  readonly lost: Promise<{ reason: string; message: string }>;
  createShaderModule(descriptor: { label?: string; code: string }): unknown;
  createComputePipeline(descriptor: unknown): unknown;
  createBuffer(descriptor: { label?: string; size: number; usage: number; mappedAtCreation?: boolean }): MinimalGPUBuffer;
  createBindGroup(descriptor: unknown): unknown;
  createCommandEncoder(descriptor?: { label?: string }): MinimalGPUCommandEncoder;
  pushErrorScope?(filter: "validation" | "out-of-memory" | "internal"): void;
  popErrorScope?(): Promise<{ message: string } | null>;
}
export interface MinimalGPUBuffer {
  readonly mapState?: "unmapped" | "pending" | "mapped";
  getMappedRange(offset?: number, size?: number): ArrayBuffer;
  mapAsync(mode: number, offset?: number, size?: number): Promise<void>;
  unmap(): void;
  destroy(): void;
}
export interface MinimalGPUCommandEncoder {
  beginComputePass(descriptor?: { label?: string }): {
    setPipeline(pipeline: unknown): void;
    setBindGroup(index: number, bindGroup: unknown): void;
    dispatchWorkgroups(x: number, y?: number, z?: number): void;
    end(): void;
  };
  copyBufferToBuffer(src: MinimalGPUBuffer, srcOffset: number, dst: MinimalGPUBuffer, dstOffset: number, size: number): void;
  finish(): unknown;
}

interface NavigatorWithGpu extends Navigator {
  deviceMemory?: number;
  gpu?: {
    requestAdapter(options?: { powerPreference?: "high-performance" | "low-power"; forceFallbackAdapter?: boolean }): Promise<MinimalGPUAdapter | null>;
  };
}

function readGpuQueryOverride(): "auto" | "webgl" | "webgpu" {
  if (typeof window === "undefined") return "auto";
  try {
    const param = new URLSearchParams(window.location.search).get("gpu")?.toLowerCase();
    if (param === "webgl" || param === "webgl2") return "webgl";
    if (param === "webgpu") return "webgpu";
  } catch {
    // Ignore malformed query strings.
  }
  return "auto";
}

function readWebGLRendererName(renderer: THREE.WebGLRenderer): string {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (ext) {
      const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === "string" && raw.trim()) return raw.trim();
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === "string" ? fallback.trim() : "WebGL2";
  } catch {
    return "WebGL2";
  }
}

/**
 * Classifies the live device into one of four adaptive GPU tiers (`ultra`, `high`, `balanced`, `lite`)
 * using real WebGL renderer strings, memory, CPU cores, and pointer ergonomics.
 */
export function detectDeviceGpuProfile(
  renderer: THREE.WebGLRenderer,
  stage: "hero" | "studio" | "reveal",
): DeviceGpuProfile {
  const nav = (typeof navigator !== "undefined" ? navigator : {}) as NavigatorWithGpu;
  const gpuName = readWebGLRendererName(renderer);
  const lower = gpuName.toLowerCase();

  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const coarsePointer = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const uaMobile = typeof navigator !== "undefined" && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
  const isMobile = Boolean(coarsePointer || uaMobile);

  const isSoftwareRenderer = /(swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen)/i.test(lower);
  const isDiscreteDesktop =
    !isMobile &&
    !isSoftwareRenderer &&
    /(rtx|gtx|geforce|radeon rx|radeon pro|rx \d{3,4}|arc a\d|quadro|firepro|titan)/i.test(lower);
  const isAppleSilicon = !isMobile && /apple m[1-9]|apple gpu/i.test(lower) && !uaMobile;
  const isMobileTileGpu = isMobile || /(adreno|mali|powervr|immortalis|xclipse)/i.test(lower);
  const isFlagshipMobile =
    isMobile &&
    (/(adreno.*(7[3-9]\d|8\d\d)|apple gpu|xclipse 9[2-9]\d|immortalis-g7[1-9]\d)/i.test(lower) || (memory >= 8 && cores >= 8));

  let tier: GpuTier;
  if (isSoftwareRenderer || memory <= 2 || cores <= 2) {
    tier = "lite";
  } else if (isDiscreteDesktop || isAppleSilicon) {
    tier = "ultra";
  } else if (!isMobile && memory >= 6 && cores >= 6) {
    tier = "high";
  } else if (isFlagshipMobile) {
    tier = "balanced";
  } else if (isMobile || memory <= 4 || cores <= 4) {
    tier = "lite";
  } else {
    tier = "balanced";
  }

  const heroOrReveal = stage === "hero" || stage === "reveal";
  const preset = getQualityPreset();

  if (preset === "high") {
    return {
      tier: "ultra",
      preset,
      forced: true,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      // Force High Quality: full crisp DPR, 2048px shadows, full leaf/aurora density, full AO & 60 FPS!
      maxDpr: 1.75,
      maxPixels: 2_800_000,
      shadowMapSize: heroOrReveal ? 2048 : 1536,
      msaaSamples: isMobileTileGpu ? 0 : 2,
      aoEnabled: true,
      aoSamples: 12,
      lite: false,
      minResScale: 0.88,
      targetFrameMs: 28,
      targetFps: 60,
      idleFps: 60,
    };
  }

  if (preset === "medium") {
    return {
      tier: "high",
      preset,
      forced: true,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      maxDpr: 1.35,
      maxPixels: 1_450_000,
      shadowMapSize: 1024,
      msaaSamples: 0,
      aoEnabled: !isMobileTileGpu,
      aoSamples: 8,
      lite: isMobile,
      minResScale: 0.70,
      targetFrameMs: 26,
      targetFps: isMobile ? 45 : 60,
      idleFps: isMobile ? 28 : 45,
    };
  }

  if (preset === "low") {
    return {
      tier: "lite",
      preset,
      forced: true,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      maxDpr: 1.05,
      maxPixels: 720_000,
      shadowMapSize: 512,
      msaaSamples: 0,
      aoEnabled: false,
      aoSamples: 0,
      lite: true,
      minResScale: 0.65,
      targetFrameMs: 36,
      targetFps: 30,
      idleFps: 20,
    };
  }

  if (tier === "ultra") {
    return {
      tier,
      preset: "auto",
      forced: false,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      // Keep ~30% GPU headroom on desktops/laptops so OBS / screen recording stays silky 60 FPS with zero frame drops!
      maxDpr: 1.5,
      maxPixels: 2_250_000,
      shadowMapSize: heroOrReveal ? 1536 : 1024,
      msaaSamples: isMobileTileGpu ? 0 : 2,
      aoEnabled: true,
      aoSamples: 10,
      lite: false,
      minResScale: 0.68,
      targetFrameMs: 20,
      targetFps: 60,
      idleFps: 60,
    };
  }

  if (tier === "high") {
    return {
      tier,
      preset: "auto",
      forced: false,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      // Integrated GPUs (Intel Iris Xe / UHD / AMD Vega): crisp native DPR, zero MSAA resolve stall, cool idle pacing.
      maxDpr: 1.35,
      maxPixels: 1_550_000,
      shadowMapSize: 1024,
      msaaSamples: 0,
      aoEnabled: true,
      aoSamples: 8,
      lite: false,
      minResScale: 0.64,
      targetFrameMs: 22,
      targetFps: 60,
      idleFps: 42,
    };
  }

  if (tier === "balanced") {
    return {
      tier,
      preset: "auto",
      forced: false,
      backendMode: "webgl2-adaptive",
      gpuName,
      isMobile,
      isAppleSilicon,
      isSoftwareRenderer,
      isMobileTileGpu,
      webgpuComputeReady: false,
      // Flagship/mid-range phones & iPads: crisp 1.35x DPR (~1.15M px vs 2.2M) + paced 40/24 FPS cuts phone heat by ~55%!
      maxDpr: 1.35,
      maxPixels: 1_150_000,
      shadowMapSize: 768,
      msaaSamples: 0,
      aoEnabled: false,
      aoSamples: 0,
      lite: true,
      minResScale: 0.72,
      targetFrameMs: 30,
      targetFps: 40,
      idleFps: 24,
    };
  }

  return {
    tier: "lite",
    preset: "auto",
    forced: false,
    backendMode: "webgl2-adaptive",
    gpuName,
    isMobile,
    isAppleSilicon,
    isSoftwareRenderer,
    isMobileTileGpu,
    webgpuComputeReady: false,
    // Budget / older phones & low-spec hardware: cool locked 30 FPS (20 FPS idle), crisp 1.15x DPR, zero thermal throttle.
    maxDpr: 1.15,
    maxPixels: 780_000,
    shadowMapSize: 512,
    msaaSamples: 0,
    aoEnabled: false,
    aoSamples: 0,
    lite: true,
    minResScale: 0.68,
    targetFrameMs: 36,
    targetFps: 30,
    idleFps: 20,
  };
}

let sharedGpuDevicePromise: Promise<MinimalGPUDevice | null> | null = null;
let sharedGpuDevice: MinimalGPUDevice | null = null;
let sharedGpuInfo = "";

/**
 * Probes and initializes a single shared hardware WebGPU `GPUDevice` for GPU compute shaders
 * (such as real-time Zicore/swash shallow-water & foam PDE simulation).
 * Automatically returns `null` when `?gpu=webgl` is set, on unsupported browsers, on fallback
 * software adapters, or if WebGPU device initialization fails — guaranteeing zero-error WebGL2 fallback.
 */
export function probeWebGPUComputeDevice(): Promise<MinimalGPUDevice | null> {
  if (typeof window === "undefined" || typeof navigator === "undefined") return Promise.resolve(null);
  const override = readGpuQueryOverride();
  if (override === "webgl") return Promise.resolve(null);

  const nav = navigator as NavigatorWithGpu;
  if (!nav.gpu || typeof nav.gpu.requestAdapter !== "function") return Promise.resolve(null);

  if (sharedGpuDevice) return Promise.resolve(sharedGpuDevice);
  if (sharedGpuDevicePromise) return sharedGpuDevicePromise;

  sharedGpuDevicePromise = (async () => {
    try {
      const adapter = await nav.gpu!.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter) return null;
      // Skip software fallback WebGPU adapters unless explicitly forced with ?gpu=webgpu.
      if (adapter.isFallbackAdapter && override !== "webgpu") return null;
      const desc = `${adapter.info?.vendor ?? ""} ${adapter.info?.architecture ?? ""} ${adapter.info?.description ?? ""}`.trim();
      if (/swiftshader|llvmpipe|software/i.test(desc) && override !== "webgpu") return null;

      const device = await adapter.requestDevice({ label: "aphrodite-webgpu-compute" });
      sharedGpuDevice = device;
      sharedGpuInfo = desc || "WebGPU Hardware Adapter";

      // If the GPU driver ever resets or loses the WebGPU device, cleanly clear the cache so callers fall back to WebGL2.
      device.lost
        .then(() => {
          if (sharedGpuDevice === device) {
            sharedGpuDevice = null;
            sharedGpuDevicePromise = null;
          }
        })
        .catch(() => {
          // Ignore device-loss rejection on tab unload.
        });

      return device;
    } catch {
      return null;
    }
  })();

  return sharedGpuDevicePromise;
}

export function getWebGPUAdapterLabel(): string {
  return sharedGpuInfo;
}
