// The world around the subject: a sky dome with sun or moon glow and procedural stars, a ground
// that melts into a hazy horizon, and the cinematic finishing passes (ambient occlusion, bloom,
// grading, vignette and grain) that turn a render into a picture.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { OpticalBloomPass } from "./optical-bloom";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { GlintPass } from "./glints";
import { createArtPass, type ArtMode } from "./art-pass";
import { createSpectrumPass } from "./spectrum-pass";
import { createCinemaPass } from "./cinema-pass";
import { VolumetricFogPass, type VolumetricFogKind } from "./volumetric-fog-pass";
import { VanGoghPass, type VanGoghOptions } from "./vangogh-pass";
import { LensPass, ScenePass } from "./lens";
import { mix, themeColor, type CinemaLook, type ColorName, type FlowerSpec, type Mood, type Setting, type SpectrumMode } from "@/lib/flower-spec";
import { SAND, seaSky } from "./undersea";
import { auroraPaletteFor } from "./aurora";

export type SkyLook = { top: string; horizon: string; bottom: string; glow: string; glowDir: [number, number, number]; glowSize: number; stars: number; haze?: number; clouds?: number };

const moodSkies: Record<Mood, SkyLook> = {
  tender: { top: "#8fb0e6", horizon: "#eaf1fb", bottom: "#d9e3f2", glow: "#fff1d6", glowDir: [0.45, 0.42, -0.78], glowSize: 0.35, stars: 0 },
  apology: { top: "#aab3d6", horizon: "#f5eef0", bottom: "#e2dce6", glow: "#ffe6d8", glowDir: [0.5, 0.25, -0.83], glowSize: 0.3, stars: 0 },
  // Missing someone: the blue hour, a low sun warming the horizon, rather than a dark night nobody asked for.
  longing: { top: "#5466ad", horizon: "#f6d6e2", bottom: "#c8c1de", glow: "#ffe6cc", glowDir: [0.2, 0.08, -0.97], glowSize: 0.65, stars: 0, haze: 0.4 },
  passion: { top: "#d9a6bb", horizon: "#fff0f1", bottom: "#ecd5dc", glow: "#ffe2e6", glowDir: [0.45, 0.3, -0.84], glowSize: 0.4, stars: 0 },
  joy: { top: "#7fb6ef", horizon: "#fff9ec", bottom: "#e6ebf5", glow: "#fff4cc", glowDir: [0.4, 0.5, -0.77], glowSize: 0.45, stars: 0 },
  gratitude: { top: "#d8b47e", horizon: "#fff1da", bottom: "#ecdcc0", glow: "#ffe0a8", glowDir: [0.45, 0.22, -0.86], glowSize: 0.55, stars: 0 },
  serene: { top: "#98c8cf", horizon: "#eff7f7", bottom: "#d6e7e8", glow: "#f2fbff", glowDir: [0.45, 0.4, -0.8], glowSize: 0.3, stars: 0 },
};
const timeSkies: Record<"night" | "sunset" | "dawn" | "overcast", SkyLook> = {
  // A low moon just over the horizon: in frame, glowing, and laying a path of light on any water.
  // Deep indigo rather than black, with a violet horizon, so a night scene still reads as color.
  night: { top: "#0b1142", horizon: "#3b3f88", bottom: "#171b4a", glow: "#fff3d6", glowDir: [0.2, 0.1, -0.97], glowSize: 0.7, stars: 1 },
  sunset: { top: "#2b2f6e", horizon: "#ff9a74", bottom: "#4a2f5a", glow: "#ffd296", glowDir: [-0.18, 0.06, -0.98], glowSize: 0.9, stars: 0, haze: 0.55 },
  dawn: { top: "#93b1ea", horizon: "#ffded0", bottom: "#e6d6e2", glow: "#fff0e0", glowDir: [0.4, 0.1, -0.9], glowSize: 0.7, stars: 0 },
  overcast: { top: "#8e9bb0", horizon: "#dbe1ea", bottom: "#c9d1dc", glow: "#ffffff", glowDir: [0.3, 0.6, -0.7], glowSize: 0.05, stars: 0 },
};

/**
 * The moonlit pond: the deep navy of a real night over still water (darker than the other nights, so the flower's own
 * light is the brightest thing there is) and a scatter of stars. The moon is up behind the viewer, where the petals'
 * moonlight comes from, so its glow never sits at the edge of the picture.
 */
export const moonpondSky: SkyLook = { top: "#050a19", horizon: "#0e1530", bottom: "#03060e", glow: "#dfe6ff", glowDir: [-0.45, 0.8, 0.4], glowSize: 0.2, stars: 0.62, haze: 0.55 };

/** The robots' studio by day: a soft blue-gray sky over a warm stone floor, darker than white so white EVE stands out. */
const robotSky: SkyLook = { top: "#8fa3bf", horizon: "#d9d3ca", bottom: "#b8ada0", glow: "#fff3dc", glowDir: [0.42, 0.4, -0.81], glowSize: 0.35, stars: 0, haze: 0.35 };
/**
 * The robots' painted field by night: a friendly nocturne, not a dark purple one. Deep blue overhead, a soft moonlit
 * blue at the horizon, and a warm moon off to one side (never right behind them), so the night feels tender.
 */
const robotNight: SkyLook = { top: "#172a5e", horizon: "#5d78b4", bottom: "#24375c", glow: "#fff4d6", glowDir: [0.3, 0.1, -0.95], glowSize: 0.6, stars: 1, haze: 0.4 };

/**
 * Day skies dressed to the flowers: a pink lotus under a blush sky, sunflowers under summer blue. Kept paler than the
 * petals so the flowers stay the brightest color in the frame.
 */
const flowerSkies: Record<Exclude<ColorName, "white">, Pick<SkyLook, "top" | "horizon" | "bottom" | "glow">> = {
  // The horizon carries the color: it fills most of the frame behind the flowers, where the top of the sky rarely shows.
  pink: { top: "#e99bc0", horizon: "#fbd3e2", bottom: "#f0c6d6", glow: "#fff1ea" },
  red: { top: "#d98799", horizon: "#f9d4d8", bottom: "#eabfc6", glow: "#fff0e2" },
  lavender: { top: "#a893e0", horizon: "#e6dbfb", bottom: "#d5c8ee", glow: "#fff4ff" },
  blue: { top: "#6ea5e8", horizon: "#cfe4f9", bottom: "#c2d8f0", glow: "#fffaf0" },
  // Sunflowers: a clear summer sky, warmed by the sun near the ground.
  yellow: { top: "#5aa6ef", horizon: "#cfe6fb", bottom: "#e6e6c6", glow: "#fff2c2" },
  orange: { top: "#ec9c7a", horizon: "#fddcc6", bottom: "#efcbb5", glow: "#ffe6c4" },
};

/** `look` pulled `k` of the way toward the flowers' own sky colors. */
function dressed(look: SkyLook, color: Exclude<ColorName, "white"> | undefined, k: number): SkyLook {
  if (!color) return look;
  const to = flowerSkies[color];
  return { ...look, top: mix(look.top, to.top, k), horizon: mix(look.horizon, to.horizon, k), bottom: mix(look.bottom, to.bottom, k), glow: mix(look.glow, to.glow, k) };
}

/** Far-off meadow under each sky, for the land outdoor scenes fade into. */
const farLand = { day: "#86a862", dawn: "#8aa070", sunset: "#6f7a48", night: "#1f3330" } as const;

/**
 * Mesh toon by day: a warm paper page, like an illustrated storybook, faintly tinted by the flowers. Outdoors the grass
 * runs out into the same paper haze, so a meadow reads as a little diorama. Rain and snow grey it a touch.
 */
const toonPaper: SkyLook = { top: "#eadcc2", horizon: "#f7efe0", bottom: "#f1e6d2", glow: "#fffaf0", glowDir: [0.45, 0.42, -0.78], glowSize: 0.12, stars: 0, haze: 0.3 };
const toonOvercast: SkyLook = { ...toonPaper, top: "#d6d3cc", horizon: "#ece8df", bottom: "#e2ddd3" };

const christmasNight: SkyLook = { ...timeSkies.night, top: "#0c1736", horizon: "#22356b", bottom: "#111d44" };
/** Fine-art dark velvet midnight / obsidian studio backdrop for luminous crystal, prism & bioluminescent portraits. */
const portraitObsidian: SkyLook = { top: "#010103", horizon: "#030306", bottom: "#010102", glow: "#0d1322", glowDir: [-0.35, 0.72, -0.58], glowSize: 0.12, stars: 0, haze: 0.12 };
const portraitMidnight: SkyLook = { top: "#040814", horizon: "#0b1428", bottom: "#030610", glow: "#24487e", glowDir: [-0.38, 0.65, -0.64], glowSize: 0.24, stars: 0, haze: 0.20 };
/** Deep velvet obsidian backdrop for dark-void SceneGraph2_1–2_5 spectrum & quadrant suites so ONLY flowers & stars glow (zero blinding flat neon sky!). */
const spectrumObsidian: SkyLook = { top: "#010104", horizon: "#020307", bottom: "#010103", glow: "#101628", glowDir: [0.28, 0.45, -0.84], glowSize: 0.08, stars: 0.62, haze: 0.06 };
const isDarkVoidSpectrum = (spec: FlowerSpec) =>
  Boolean(spec.spectrum && spec.spectrum !== "sumie" && spec.spectrum !== "manga" && spec.spectrum !== "ukiyoe" && !spec.effects.includes("aurora"));
/** Blue-hour twilight sky with procedural moody clouds & peach-gold sunset ribbon behind distant mountains (Reference Image 4!). */
const lanternHillSky: SkyLook = { top: "#243448", horizon: "#788aa0", bottom: "#0c1728", glow: "#ffd6a2", glowDir: [-0.46, 0.085, -0.88], glowSize: 0.72, stars: 0.06, haze: 0.36, clouds: 1 };

/**
 * WALL-E, EVE and the snowman alone stand on a plain studio floor, unless a time of day or weather is said ("Eve waving
 * at sunset", "WALL-E in the rain"): then they're outdoors, on an open field under that sky.
 */
export const robotsOutdoors = (spec: FlowerSpec) => !!spec.bare && (spec.sky !== "day" || spec.weather.length > 0 || spec.effects.includes("seeds") || spec.effects.includes("aurora"));

export function skyFor(spec: FlowerSpec): SkyLook {
  if (isDarkVoidSpectrum(spec) && spec.setting !== "underwater") return spectrumObsidian;
  if (spec.setting === "portrait") {
    return spec.effects.includes("crystaldew") && !spec.effects.includes("prism") ? portraitMidnight : portraitObsidian;
  }
  if (spec.effects.includes("aurora") && spec.setting !== "underwater") {
    const pal = auroraPaletteFor(spec);
    return {
      top: `#${pal.zenith.getHexString()}`,
      horizon: `#${pal.horizon.getHexString()}`,
      bottom: "#02050c",
      glow: `#${pal.mid.getHexString()}`,
      glowDir: [0.08, 0.24, -0.96],
      glowSize: 0.12,
      stars: 0.65,
      haze: 0.42,
    };
  }
  if (spec.setting === "lanternhill") {
    return spec.sky === "night"
      ? { ...lanternHillSky, top: "#0c1528", horizon: "#364b74", glow: "#b8ceff", stars: 0.65 }
      : lanternHillSky;
  }
  if (spec.setting === "moonpond") return moonpondSky;
  // Under the sea, the water all round takes the sky's place.
  if (spec.setting === "underwater") return seaSky(spec.sky);
  // A Christmas gift at night stands in the deep navy of a winter shop window, never tinted by flowers.
  if (spec.setting === "christmas" && spec.sky === "night") return christmasNight;
  if (spec.style === "toon" && spec.sky === "day") return dressed(spec.weather.some(w => w !== "mist") ? toonOvercast : toonPaper, themeColor(spec), 0.16);
  // The open field by night (the robots, a meadow, a pond, a waterfall, or a Christmas winter diorama/holiday tree village):
  // the tender moonlit blue nocturne with glowing full moon and silver horizon over the snowy hills.
  // Deep cosmic-violet starry night when shooting stars, fireworks, or wish sky lanterns are requested so additive beams, bursts & golden lanterns blaze vividly!
  if ((spec.effects.includes("shootingstars") || spec.effects.includes("fireworks") || spec.effects.includes("skylanterns")) && spec.sky === "night" && spec.style !== "toon" && !spec.effects.includes("aurora")) {
    return {
      top: "#040312",
      horizon: "#1c1846",
      bottom: "#0b0d24",
      glow: "#ece8ff",
      glowDir: [0.38, 0.14, -0.91],
      glowSize: 0.34,
      stars: 1,
      haze: 0.24,
    };
  }
  const isHolidayVillage = spec.setting === "holidaytree" && spec.holidayTree?.world === "village";
  if (spec.sky === "night" && spec.style !== "toon" && (robotsOutdoors(spec) || (!spec.bare && (["pond", "meadow", "waterfall", "diorama"].includes(spec.setting) || isHolidayVillage)))) {
    const theme = (spec.bare || spec.setting === "diorama" || isHolidayVillage) ? undefined : themeColor(spec);
    return theme ? { ...robotNight, horizon: mix(robotNight.horizon, flowerSkies[theme].top, 0.25) } : robotNight;
  }
  const look = skyOf(spec);
  if (spec.bare ? !robotsOutdoors(spec) : !natural.includes(spec.setting)) return look;
  // Outdoors, the land runs on to the horizon: the ground fades into green meadow haze rather than into the sky's color.
  return { ...look, bottom: mix(look.bottom, farLand[spec.sky], 0.6), haze: Math.max(look.haze ?? 0.3, 0.45) };
}

function skyOf(spec: FlowerSpec): SkyLook {
  const theme = themeColor(spec);
  // At night only the horizon takes the flowers' color, a faint glow under the stars.
  if (spec.sky === "night") return { ...timeSkies.night, horizon: theme ? mix(timeSkies.night.horizon, flowerSkies[theme].top, 0.3) : timeSkies.night.horizon };
  if (spec.sky !== "day") return dressed(timeSkies[spec.sky], theme, 0.2);
  if (spec.bare && !spec.weather.some(w => w !== "mist")) return robotSky;
  if (spec.weather.some(w => w !== "mist")) return dressed(timeSkies.overcast, theme, 0.15);
  // The feeling sets the light; the flowers set the colors.
  return dressed(moodSkies[spec.mood], theme, 0.7);
}

const natural: Setting[] = ["pond", "meadow", "waterfall", "moonpond", "diorama"];

/** The ground: a seamless studio floor for bouquets and vases, grass or snow that fades into haze for outdoor scenes. */
export function groundFor(spec: FlowerSpec, sky: SkyLook) {
  if (isDarkVoidSpectrum(spec) && spec.setting !== "underwater") return new THREE.Color("#010205");
  // Robots alone stand on a plain warm stone floor (a lotus they hold doesn't make a pond).
  if (spec.bare && !robotsOutdoors(spec)) return new THREE.Color(spec.sky === "night" ? "#3d4260" : "#b3a596").lerp(new THREE.Color(sky.horizon), 0.15);
  if (spec.setting === "portrait") return new THREE.Color("#020308");
  if (spec.setting === "lanternhill") return new THREE.Color("#0b1424");
  if (spec.setting === "moonpond") return new THREE.Color("#04070f");
  if (spec.setting === "diorama" || (spec.setting === "holidaytree" && spec.holidayTree?.world === "village")) return new THREE.Color(spec.sky === "night" ? "#6d7fa8" : "#e3ecf7").lerp(new THREE.Color(sky.horizon), 0.18);
  // (The sand under the water, tinged with its blue: the light thrown back up.)
  if (spec.setting === "underwater") return new THREE.Color(SAND).lerp(new THREE.Color(sky.bottom), 0.4);
  if (natural.includes(spec.setting) || robotsOutdoors(spec)) {
    const grass = new THREE.Color(spec.sky === "night" ? "#1a2a24" : spec.sky === "sunset" ? "#55703a" : "#4f8238");
    return grass.lerp(new THREE.Color(sky.horizon), 0.08);
  }
  return new THREE.Color(sky.horizon).lerp(new THREE.Color(sky.bottom), 0.55);
}

/** The color of distance: the horizon, pulled a little toward the land so sunsets keep a darker ground. */
export function hazeOf(look: SkyLook) {
  return new THREE.Color(look.horizon).lerp(new THREE.Color(look.bottom), look.haze ?? 0.3);
}

export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, haze: { value: new THREE.Color() },
    glow: { value: new THREE.Color() }, glowDir: { value: new THREE.Vector3(0, 0.4, -1).normalize() }, glowSize: { value: 0.3 },
    stars: { value: 0 }, clouds: { value: 0 }, time: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // always at the far plane
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 top, horizon, bottom, haze, glow, glowDir;
      uniform float glowSize, stars, clouds, time;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float hash2(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float vnoise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float cloudFbm(vec2 p) {
        float s = 0.0, a = 0.5;
        mat2 m = mat2(1.62, 1.18, -1.18, 1.62);
        for (int i = 0; i < 5; i++) { s += a * vnoise2(p); p = m * p + vec2(3.7, 1.9); a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0
          ? mix(horizon, top, pow(clamp(h * 1.6, 1e-4, 1.0), 0.6))
          : mix(horizon, bottom, pow(clamp(-h * 3.0, 1e-4, 1.0), 0.6));
        // The haze at the horizon is exactly the fog color, so land and sky meet without a seam.
        col = mix(haze, col, smoothstep(0.0, 0.09, h));
        float lift = smoothstep(0.0, 0.1, h);
        // Strictly clamp g into [1e-4, 1.0] so mobile GPUs (Adreno FP16) never produce NaN from pow(0) or +Inf from pow(>1, 1400)!
        float g = clamp(dot(d, normalize(glowDir)), 1e-4, 1.0);
        if (clouds > 0.01) {
          // Photorealistic blue-hour dusk horizon ribbon (warm peach-apricot afterglow peeking behind mountains) + layered FBM twilight clouds!
          float az = clamp(dot(normalize(vec2(d.x, d.z)), normalize(vec2(glowDir.x, glowDir.z))), -1.0, 1.0);
          float afterglow = smoothstep(0.32, 0.99, az) * exp(-pow((h - 0.068) / 0.055, 2.0));
          float softBand = smoothstep(0.05, 0.85, az) * exp(-pow((h - 0.09) / 0.11, 2.0));
          col += vec3(1.18, 0.78, 0.46) * afterglow * 0.68 * clouds;
          col += vec3(0.68, 0.52, 0.42) * softBand * 0.24 * clouds;
          if (h > 0.015) {
            vec2 planeUv = d.xz / (h + 0.18);
            vec2 drift = vec2(time * 0.008, -time * 0.004);
            float c1 = cloudFbm(planeUv * vec2(0.85, 1.55) + drift);
            float c2 = cloudFbm(planeUv * vec2(2.1, 3.2) - drift * 1.4 + vec2(7.3, 4.1));
            float deck = smoothstep(0.42, 0.80, c1 * 0.74 + c2 * 0.26) * smoothstep(0.02, 0.15, h) * smoothstep(0.95, 0.12, h);
            float denseBelly = smoothstep(0.56, 0.86, c1 * 0.82 + c2 * 0.18);
            vec3 cloudDark = mix(vec3(0.14, 0.19, 0.27), vec3(0.22, 0.28, 0.37), 1.0 - denseBelly);
            vec3 cloudRim = mix(vec3(0.42, 0.50, 0.60), vec3(0.88, 0.68, 0.52), smoothstep(0.45, 0.95, az) * exp(-h * 5.2));
            vec3 cloudCol = mix(cloudRim, cloudDark, denseBelly * 0.82);
            col = mix(col, cloudCol, deck * 0.86 * clouds);
          }
        } else {
          // A crisp disc, white-hot at the center and warm at the rim, in a soft glow that fades into the sky.
          float disc = smoothstep(0.99962, 0.99978, g);
          float core = smoothstep(0.99972, 0.99995, g);
          vec3 face = mix(glow, vec3(1.0, 0.98, 0.94), core);
          col = mix(col, face * (1.25 + stars), disc);
          col += glow * (pow(g, 1400.0) * 0.45 + pow(g, 160.0) * 0.32 * glowSize + pow(g, 14.0) * 0.07 * glowSize * (1.0 - stars)) * lift;
        }
        if (stars > 0.0) {
          vec3 p = d * 220.0, cell = floor(p);
          float r = hash(cell), twinkle = 0.6 + 0.4 * sin(time * 2.0 + r * 60.0);
          float star = step(0.987, r) * smoothstep(0.32, 0.0, length(fract(p) - 0.5)) * smoothstep(0.02, 0.25, h);
          col += vec3(0.85, 0.9, 1.0) * star * twinkle * stars * (1.2 + 2.0 * step(0.997, r)) * (1.0 - clouds * 0.72);
        }
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), material);
  mesh.renderOrder = -1;
  mesh.userData.noInk = true;
  mesh.frustumCulled = false;
  const target = { top: new THREE.Color(), horizon: new THREE.Color(), bottom: new THREE.Color(), haze: new THREE.Color(), glow: new THREE.Color(), glowDir: new THREE.Vector3(), glowSize: 0.3, stars: 0, clouds: 0 };
  return {
    mesh, uniforms,
    set(look: SkyLook, immediate: boolean) {
      target.top.set(look.top); target.horizon.set(look.horizon); target.bottom.set(look.bottom); target.glow.set(look.glow);
      target.haze.copy(hazeOf(look));
      target.glowDir.set(...look.glowDir).normalize(); target.glowSize = look.glowSize; target.stars = look.stars; target.clouds = look.clouds ?? 0;
      if (immediate) this.ease(1);
    },
    ease(k: number) {
      uniforms.top.value.lerp(target.top, k); uniforms.horizon.value.lerp(target.horizon, k); uniforms.bottom.value.lerp(target.bottom, k); uniforms.haze.value.lerp(target.haze, k);
      uniforms.glow.value.lerp(target.glow, k); uniforms.glowDir.value.lerp(target.glowDir, k).normalize();
      uniforms.glowSize.value += (target.glowSize - uniforms.glowSize.value) * k;
      uniforms.stars.value += (target.stars - uniforms.stars.value) * k;
      uniforms.clouds.value += (target.clouds - uniforms.clouds.value) * k;
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}

/** Color grade, vignette and a whisper of film grain, applied after tone mapping. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.32 }, lift: { value: new THREE.Color("#0d1630") }, grain: { value: 0.018 }, curve: { value: 0.22 },
    paper: { value: 0 }, paperTint: { value: new THREE.Color("#f6eedf") }, paperLift: { value: 1 }, paperDark: { value: new THREE.Color(0.17, 0.115, 0.095) }, paperWarm: { value: new THREE.Vector3(1.02, 1.0, 0.97) }, highlight: { value: new THREE.Color("#ffffff") },
    wash: { value: 0 }, texel: { value: new THREE.Vector2(1, 1) } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time, vignette, grain, curve, paper, paperLift, wash; uniform vec3 lift, paperTint, paperDark, paperWarm, highlight; uniform vec2 texel; varying vec2 vUv;
    // Precision-safe hash without sin() so smooth skies/gradients never show trig-precision shimmer across GPUs
    float rand(vec2 co) {
      vec3 p3 = fract(vec3(co.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // Gentle S-curve for depth, shadows nudged toward cool blue, highlights left clean.
      vec3 col = c.rgb;
      if (wash > 0.0) {
        // Watercolor: the paint bleeds a little (a few nearby samples, wandering with the paper), pools darker where one
        // color meets another (wet edges), settles into the paper's tooth in the mid tones (granulation), and never
        // reaches full black or full saturation in the shadows.
        vec2 px = gl_FragCoord.xy;
        vec2 j = (vec2(vnoise(px * 0.045), vnoise(px * 0.045 + 17.0)) - 0.5) * 7.0 * texel;
        vec3 soft = (c.rgb * 2.0 + texture2D(tDiffuse, vUv + j).rgb + texture2D(tDiffuse, vUv - j * 0.6 + vec2(texel.x * 2.0, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, texel.y * 3.0) + j * 0.3).rgb) / 5.0;
        vec3 nx = texture2D(tDiffuse, vUv + vec2(texel.x * 2.0, 0.0)).rgb, ny = texture2D(tDiffuse, vUv + vec2(0.0, texel.y * 2.0)).rgb;
        float edge = length(nx - c.rgb) + length(ny - c.rgb);
        vec3 w = mix(vec3(dot(soft, vec3(0.333))), soft, 1.1);
        w *= 1.0 - smoothstep(0.06, 0.35, edge) * 0.2;
        float gran = vnoise(px * 0.7) * 0.55 + vnoise(px * 0.2) * 0.45;
        float mid = 1.0 - abs(dot(w, vec3(0.333)) - 0.5) * 2.0;
        w *= 1.0 - (gran - 0.5) * 0.16 * mid;
        w = mix(w, vec3(1.0, 0.985, 0.95), 0.1);
        col = mix(col, w, wash);
      }
      col = mix(col, col * col * (3.0 - 2.0 * col), curve);
      col += lift * (1.0 - smoothstep(0.0, 0.45, dot(col, vec3(0.333)))) * 0.35 * (1.0 - paper);
      // Split toning: the bright parts lean toward the light's own color (gold at sunset, silver under the moon).
      col *= mix(vec3(1.0), highlight, smoothstep(0.45, 1.0, dot(col, vec3(0.333))) * 0.12 * (1.0 - paper));
      float v = smoothstep(0.95, 0.25, length((vUv - 0.5) * vec2(1.05, 1.0)));
      col *= mix(1.0 - vignette, 1.0, v);
      // Subtle temporally-stable micro-dither (prevents 8-bit sky banding with zero 60Hz shimmer/flicker!)
      col += (rand(gl_FragCoord.xy) - 0.5) * grain;
      if (paper > 0.0) {
        // Mesh toon is painted on paper. The paper is fixed to the page (it doesn't move with the scene), so it reads as
        // the sheet the picture is on: fine tooth, long fibers, and soft blooms where the wash pooled.
        vec2 px = gl_FragCoord.xy;
        float tooth = vnoise(px * 0.9) * 0.5 + vnoise(px * 0.33) * 0.5;
        float fiber = vnoise(vec2(px.x * 0.035 + px.y * 0.012, px.y * 0.5));
        float pool = vnoise(px * 0.0045) * 0.6 + vnoise(px * 0.012) * 0.4;
        // Warm, gently muted paint: ink is a deep warm brown, never black, and whites are cream.
        vec3 painted = col * paperWarm;
        // (Only by day: a night keeps its deep blues.)
        painted = mix(painted, mix(paperDark, vec3(1.0, 0.985, 0.95), clamp(painted, 0.0, 1.0)), paperLift);
        painted *= 1.0 + (tooth - 0.5) * 0.045 + (fiber - 0.5) * 0.012 + (pool - 0.5) * 0.05;
        // The picture thins out toward the edge of the page instead of darkening into a vignette.
        float edge = smoothstep(0.42, 0.78, length((vUv - 0.5) * vec2(1.0, 1.18)) + (pool - 0.5) * 0.12);
        painted = mix(painted, paperTint * (1.0 + (tooth - 0.5) * 0.04), edge * 0.45);
        col = mix(col, painted, paper);
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

/**
 * HDR NaN/Inf firewall run right before UnrealBloomPass: kills any NaN, -Inf, +Inf, or FP16 overflow (>60000)
 * from specular peaks or mobile driver precision edge cases so bloom can NEVER smear a bad pixel into flashing white blobs!
 */
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 safe = vec3(
        (c.r >= 0.0 && c.r < 60000.0) ? min(c.r, 12.0) : 0.0,
        (c.g >= 0.0 && c.g < 60000.0) ? min(c.g, 12.0) : 0.0,
        (c.b >= 0.0 && c.b < 60000.0) ? min(c.b, 12.0) : 0.0
      );
      gl_FragColor = vec4(safe, 1.0);
    }`,
};

/**
 * Paint: every frame turned into brushwork, for the robots' open field.
 *  · Strokes follow the shapes: the direction comes from the edges in the picture (across a slope of light, along an
 *    edge), and in open areas (sky, a field) it wanders slowly, the way a painter's hand does.
 *  · Each spot takes the calmest of four little patches of color laid along that stroke (an oriented Kuwahara filter,
 *    with soft weights), so detail becomes flat dabs of paint with crisp edges between them, never a blur.
 *  · `oil` (0…1) sets the medium. Gouache by day: matte and chalky, the darks lifted, pigment gathering at shape edges,
 *    on paper. Oil when the sun is low: richer color, and thick strokes that catch the light (impasto) on canvas.
 */
const PaintShader = {
  defines: { R: 3 },
  uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, scale: { value: 1 }, oil: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 texel; uniform float scale, oil;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    // (A cheap hash, no sine: this runs dozens of times a pixel.)
    float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    vec3 at(vec2 o) { return texture2D(tDiffuse, vUv + o * texel).rgb; }
    void main() {
      vec2 px = vUv / texel;
      // The slope of the light round this spot (Sobel), two pixels out.
      float k = 1.5 * scale;
      float a00 = luma(at(vec2(-k, -k))), a10 = luma(at(vec2(0.0, -k))), a20 = luma(at(vec2(k, -k)));
      float a01 = luma(at(vec2(-k, 0.0))), a21 = luma(at(vec2(k, 0.0)));
      float a02 = luma(at(vec2(-k, k))), a12 = luma(at(vec2(0.0, k))), a22 = luma(at(vec2(k, k)));
      vec2 g = vec2(a20 + 2.0 * a21 + a22 - a00 - 2.0 * a01 - a02, a02 + 2.0 * a12 + a22 - a00 - 2.0 * a10 - a20);
      float edge = length(g);
      // (In open areas mostly level strokes, as a painter lays in a sky or a field, each a little tilted.)
      float turn = (vn(px / (140.0 * scale)) - 0.5) * 1.3 + (vn(px / (23.0 * scale) + 5.0) - 0.5) * 0.5;
      vec2 wander = vec2(cos(turn), sin(turn));
      vec2 along = edge > 1e-4 ? vec2(-g.y, g.x) / edge : wander;
      if (dot(along, wander) < 0.0) along = -along;
      vec2 dir = normalize(mix(wander, along, smoothstep(0.07, 0.3, edge)) + 1e-4), across = vec2(-dir.y, dir.x);

      // The four patches along the stroke: their mean colors and how much each varies.
      vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
      vec3 q0 = vec3(0.0), q1 = vec3(0.0), q2 = vec3(0.0), q3 = vec3(0.0);
      // (Finer strokes on the subject in the middle of the picture, broader ones round it, as a painter works.)
      vec2 fromMiddle = (vUv - 0.5) * vec2(texel.y / texel.x, 1.0);
      float broad = mix(0.4, 1.0, smoothstep(0.08, 0.36, length(fromMiddle)));
      for (int i = -R; i <= R; i++) for (int j = -R; j <= R; j++) {
        vec3 c = at((dir * float(i) * 2.6 + across * float(j) * 1.3) * scale * broad), cc = c * c;
        if (i <= 0 && j <= 0) { m0 += c; q0 += cc; }
        if (i >= 0 && j <= 0) { m1 += c; q1 += cc; }
        if (i <= 0 && j >= 0) { m2 += c; q2 += cc; }
        if (i >= 0 && j >= 0) { m3 += c; q3 += cc; }
      }
      float n = float((R + 1) * (R + 1));
      m0 /= n; m1 /= n; m2 /= n; m3 /= n;
      vec3 v0 = q0 / n - m0 * m0, v1 = q1 / n - m1 * m1, v2 = q2 / n - m2 * m2, v3 = q3 / n - m3 * m3;
      float s0 = v0.r + v0.g + v0.b, s1 = v1.r + v1.g + v1.b, s2 = v2.r + v2.g + v2.b, s3 = v3.r + v3.g + v3.b;
      float least = min(min(s0, s1), min(s2, s3));
      float w0 = exp(-(s0 - least) * 420.0), w1 = exp(-(s1 - least) * 420.0), w2 = exp(-(s2 - least) * 420.0), w3 = exp(-(s3 - least) * 420.0);
      vec3 col = (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / (w0 + w1 + w2 + w3);

      // The marks of the brush: fine noise smeared along the stroke (a line-integral convolution), so it streaks with
      // the stroke and stays narrow across it, and sits still on the screen.
      vec2 p = px / scale;
      float streak = 0.0;
      for (int k = -4; k <= 4; k++) streak += vn((p + dir * float(k) * 2.0) / 2.1);
      streak = clamp((streak / 9.0 - 0.5) * 2.8 + 0.5, 0.0, 1.0);
      streak = mix(streak, vn(p / 38.0), 0.25); // (and whole strokes a shade lighter or darker than their neighbors)
      float tooth = vn(p * 0.45) - 0.5;

      // Gouache: flat, matte, chalky; the darks lifted, a little pigment gathered at the edges of shapes.
      vec3 gouache = col * (0.975 + 0.045 * streak);
      gouache = mix(gouache, gouache * 0.9 + 0.07, 0.32);
      gouache *= 1.0 - smoothstep(0.08, 0.35, edge) * 0.1;
      gouache *= 1.0 + tooth * 0.04;

      // Oil: richer and deeper, each stroke a ridge of paint lit from the upper left, on a canvas weave.
      vec2 slope = vec2(dFdx(streak), dFdy(streak));
      float relief = clamp(dot(slope, vec2(-0.7, 0.7)) * 1.3, -0.5, 0.5);
      vec3 oilPaint = col * (0.955 + 0.09 * streak);
      float l = luma(oilPaint);
      oilPaint = (mix(vec3(l), oilPaint, 1.15) - 0.5) * 1.05 + 0.5;
      oilPaint *= 1.0 + relief * 0.25;
      oilPaint += vec3(1.0, 0.96, 0.88) * smoothstep(0.12, 0.4, relief) * 0.06 * (0.3 + l);
      float weave = sin(px.x * 1.7 / scale) * sin(px.y * 1.7 / scale);
      oilPaint *= 1.0 + weave * 0.018 + tooth * 0.025;

      gl_FragColor = vec4(clamp(mix(gouache, oilPaint, oil), 0.0, 1.0), 1.0);
    }`,
};

/**
 * Mesh toon's ink: outlines drawn from a pre-render of every solid surface's depth and facing. A silhouette is where
 * the depth jumps (read as the curvature of 1/depth, which is zero across any flat floor, so the ground never sprouts
 * false lines); a crease is where the facing turns sharply. The line goes on the nearer side only, so it hugs the shape
 * like an inked contour, and fades into the distance with the haze.
 */
const InkShader = {
  uniforms: {
    tDiffuse: { value: null }, tNormal: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2(1, 1) },
    width: { value: 1 }, near: { value: 0.1 }, far: { value: 100 }, ink: { value: new THREE.Color() }, strength: { value: 0 }, pure: { value: 0 }, steady: { value: 0 },
    fadeNear: { value: 10 }, fadeFar: { value: 20 },
  },
  // (The ink is written in linear light, before the picture is toned for the screen.)
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tNormal, tDepth; uniform vec2 texel; uniform float width, near, far, strength, fadeNear, fadeFar, pure, steady; uniform vec3 ink;
    varying vec2 vUv;
    float inv(vec2 uv) { return 1.0 / max(-perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far), 1e-3); }
    vec4 facing(vec2 uv) { vec4 n = texture2D(tNormal, uv); return vec4(normalize(n.xyz * 2.0 - 1.0), n.a); }
    // Alpha says how a surface is inked: 1 fully, 0.5 quietly (grass: it hides what's behind it but draws no lines of
    // its own), 0 nothing there.
    float crease(vec4 a, vec4 b) { return smoothstep(0.5, 0.8, 1.0 - dot(a.xyz, b.xyz)) * step(0.75, a.a) * step(0.75, b.a); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    // How far this pixel stands nearer than its neighbors, at a reach of d: the near side of a silhouette.
    float outline(vec2 uv, vec2 dx, vec2 dy, float w) {
      float lap = min(inv(uv - dx) + inv(uv + dx) - 2.0 * w, 0.0) + min(inv(uv - dy) + inv(uv + dy) - 2.0 * w, 0.0);
      return smoothstep(0.015, 0.05, -lap / w);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 px = vUv / texel;
      // A drawn line isn't ruler-straight: the sampling wanders a fraction of a pixel, slowly along the line.
      // (Mesh toon's line is steady: no wander, no brush pressure.)
      vec2 uv = vUv + (vec2(vnoise(px * 0.045), vnoise(px * 0.045 + 31.0)) - 0.5) * texel * width * 1.1 * (1.0 - steady);
      vec2 dx = vec2(texel.x * width, 0.0), dy = vec2(0.0, texel.y * width);
      float w = inv(uv);
      vec4 n = facing(uv);
      float inked = step(0.75, n.a);
      // Outer contours are drawn with a fuller brush than the creases inside a shape.
      float contour = max(outline(uv, dx, dy, w), outline(uv, dx * 1.8, dy * 1.8, w) * 0.85) * inked;
      float inner = max(crease(n, facing(uv + dx)), crease(n, facing(uv + dy))) * 0.6;
      // Brush pressure: each line darkens and lightens a little along its length.
      float pressure = mix(0.85 + 0.3 * vnoise(px * 0.02), 1.0, steady);
      float edge = clamp(max(contour, inner) * pressure, 0.0, 1.0);
      float fade = 1.0 - smoothstep(fadeNear, fadeFar, 1.0 / w);
      // Colored ink: a deep shade of what the line goes round, in warm brown, the way a painter outlines in sepia.
      // (Drawn: the illustrator's own ink, one color all round.)
      vec3 line = mix(mix(c.rgb * 0.16, ink, 0.72), ink, pure);
      gl_FragColor = vec4(mix(c.rgb, line, edge * fade * strength), c.a);
    }`,
};

/**
 * three r187 rewrote the bloom blur (wider kernels, new weights: three.js PR #31528), so the same strength spread the
 * moon's halo much further across a night sky. This brings it back to the glow every scene was tuned with on r180,
 * measured against r180 screenshots of the same night scenes; by day the high threshold leaves almost nothing to bloom.
 */
const BLOOM_R187 = 0.72;

/**
 * Ultra-fast zero-redraw Depth-Based Screen-Space Ambient Occlusion (Three.js r188 compatible!).
 * Reads `scenePass.depthTexture` directly — zero duplicate geometry draw calls, zero DoubleSide petal flicker,
 * and soft natural contact/crease shading in petal folds, ribbons, and grounded objects.
 */
const DepthAOShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    texel: { value: new THREE.Vector2(1 / 1000, 1 / 1000) },
    near: { value: 0.25 },
    far: { value: 140 },
    intensity: { value: 0.42 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse, tDepth;
    uniform vec2 texel;
    uniform float near, far, intensity;
    varying vec2 vUv;
    float linDepth(vec2 uv) {
      float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
      return (2.0 * near * far) / max(far + near - z * (far - near), 0.0001);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d0 = linDepth(vUv);
      // Skip distant sky & horizon where AO adds zero value.
      if (d0 > far * 0.65) { gl_FragColor = c; return; }
      float occ = 0.0;
      float rad = clamp(18.0 / max(d0, 1.2), 2.5, 11.0);
      // 8 golden-angle dual-ring depth samples with smooth range attenuation (zero dark halo artifacts!).
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 2.399963 + 0.35;
        float r = rad * (0.45 + 0.55 * (float(i) / 7.0));
        vec2 off = vec2(cos(a), sin(a)) * texel * r;
        float ds = linDepth(clamp(vUv + off, vec2(0.001), vec2(0.999)));
        float diff = d0 - ds;
        float rangeCheck = smoothstep(0.52, 0.04, abs(diff));
        occ += smoothstep(0.012, 0.16, diff) * rangeCheck;
      }
      float ao = 1.0 - clamp((occ / 8.0) * intensity, 0.0, 0.48);
      gl_FragColor = vec4(c.rgb * ao, c.a);
    }`,
};

export function createFinish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, options: { ao: boolean; pixelRatio: number; lite?: boolean; msaaSamples?: number; aoSamples?: number }) {
  // Never allocate MSAA on EffectComposer's HalfFloat ping-pong buffers (triggers white tile-resolve flashes on Qualcomm Adreno / Android Chrome!).
  // Desktop renders the 3D scene once into a multisampled ScenePass and blits into samples:0 ping-pong buffers; mobile uses samples:0 + crisp DPR.
  const samples = options.msaaSamples ?? (options.lite ? 0 : (options.pixelRatio >= 1.4 ? 2 : 4));
  // Always draw via ScenePass (samples:0 on lite/mobile) so EVERY tier has a real hardware depth buffer for
  // depth-occluded volumetric god rays, lens flares & fast zero-redraw ambient occlusion!
  const scenePass = new ScenePass(scene, camera, samples);
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(scenePass);
  let ao: ShaderPass | null = null;
  if (options.ao) {
    ao = new ShaderPass(DepthAOShader);
    ao.uniforms.tDepth.value = scenePass.depthTexture;
    ao.uniforms.intensity.value = (options.aoSamples ?? 12) >= 10 ? 0.46 : 0.36;
    composer.addPass(ao);
  }
  // The lens (depth of field and volumetric sun rays), reading `scenePass.depthTexture`; lite skips heavy bokeh blur.
  const lens = options.ao ? new LensPass(scenePass.depthTexture, camera) : null;
  if (lens) composer.addPass(lens);
  // Physically-based Dual-Filter Karis-Average HDR Optical Bloom (silky artistic glow, zero chalky white fog!)
  const bloom = new OpticalBloomPass(0.30, 0.40, 1.2, Boolean(options.lite));
  let dropped = false;
  // Mesh toon's ink, only while toon is on: drawn before bloom, so a glowing moon still glows over its outline.
  const ink = new ShaderPass(InkShader);
  ink.enabled = false;
  const facingTarget = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2) });
  ink.uniforms.tNormal.value = facingTarget.texture;
  ink.uniforms.tDepth.value = facingTarget.depthTexture;
  const facingMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  // (No blending, or three would write it as fully opaque and lose the 0.5 that marks it quiet.)
  const quietMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, opacity: 0.5, blending: THREE.NoBlending });
  const unseen: THREE.Object3D[] = [], clear = new THREE.Color();
  const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  // See-through things (mist, sprites, sparks, the sky dome) have no outline; solid ones drawn with a cutout do.
  const noInk = (o: THREE.Object3D) => {
    if ((o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || o.userData.noInk || o.userData.noAO) return true;
    const material = (o as THREE.Mesh).material;
    // Glass is see-through too, but a drawn vase still has its outline.
    return !!material && (Array.isArray(material) ? material : [material]).some(m => m.transparent && !m.depthWrite && !m.userData.inkGlass);
  };
  const quiet = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m : [m]).some(x => x.userData.quietInk);
  // A paper cut-out (a picture drawn on a see-through sheet, its material marked `cutout`) is outlined along its drawing,
  // not round its sheet.
  const cutFacing = new Map<THREE.Texture, THREE.ShaderMaterial>();
  const cutMaterial = (map: THREE.Texture) => {
    let m = cutFacing.get(map);
    if (!m) {
      const made = new THREE.ShaderMaterial({
        uniforms: { map: { value: map } }, side: THREE.DoubleSide,
        vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vFacing;
          void main() { vUv = uv; vFacing = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`uniform sampler2D map; varying vec2 vUv; varying vec3 vFacing;
          void main() { if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(normalize(vFacing) * (gl_FrontFacing ? 1.0 : -1.0) * 0.5 + 0.5, 1.0); }`,
      });
      cutFacing.set(map, made);
      map.addEventListener("dispose", () => { made.dispose(); cutFacing.delete(map); });
      m = made;
    }
    return m;
  };
  const cutout = (m: THREE.Material | THREE.Material[]) => {
    const one = Array.isArray(m) ? undefined : (m as THREE.MeshStandardMaterial);
    return one && one.userData.cutout && one.map ? one.map : null; // (marked by the cut-outs themselves: plain meshes only)
  };
  const drawFacing = () => {
    scene.traverseVisible(o => {
      if (noInk(o)) { unseen.push(o); return; }
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      swapped.push([mesh, mesh.material]);
      const cut = cutout(mesh.material);
      mesh.material = mesh.userData.quietInk || quiet(mesh.material) ? quietMaterial : cut ? cutMaterial(cut) : facingMaterial;
    });
    for (const o of unseen) o.visible = false;
    const background = scene.background, shadows = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    scene.background = null; renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(facingTarget);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(null);
      renderer.setClearColor(clear, alpha);
      scene.background = background; renderer.shadowMap.autoUpdate = shadows;
      for (const [mesh, material] of swapped) mesh.material = material;
      for (const o of unseen) o.visible = true;
      unseen.length = 0; swapped.length = 0;
    }
  };
  composer.addPass(ink);
  const sanitize = new ShaderPass(SanitizeShader);
  composer.addPass(sanitize);
  // Post-processing Volumetric 3D Cloud & Smoke Fog (3D Tri-Noise raymarch + 5x5 Joint Bilateral Upsampling).
  const volumetricFog = new VolumetricFogPass(scenePass.depthTexture, Boolean(options.lite));
  composer.addPass(volumetricFog);
  composer.addPass(bloom);
  // Star glints on the brightest lights, at night only (by day nothing is bright enough to need one).
  const glint = new GlintPass(options.lite);
  glint.enabled = false;
  composer.addPass(glint);
  const output = new OutputPass();
  composer.addPass(output);
  // The paint pass (the robots' open field only), on the finished colors, before the grade's vignette and grain.
  const paintPass = new ShaderPass({ ...PaintShader, defines: { R: options.lite ? 2 : 3 } });
  paintPass.enabled = false;
  composer.addPass(paintPass);
  // Real-time WebGPU-accelerated Van Gogh Impasto Living Canvas pass (woven linen frame + directional Kuwahara brushstrokes + sun orb).
  const vanGoghPass = new VanGoghPass(scenePass.depthTexture);
  composer.addPass(vanGoghPass);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  // Real-time cinematic photography, depth-occluded volumetric god rays & optical lens flare pass.
  const cinemaPass = createCinemaPass(scenePass.depthTexture);
  composer.addPass(cinemaPass.pass);
  // Real-time Maxime Heckel-inspired ASCII art, 8x8 Bayer Pixel art, Pixel-Sculpted ASCII+Pixel, and Slanted Shattered Glass view.
  const artPass = createArtPass();
  composer.addPass(artPass.pass);
  // Camera-locked 4-slice Multi-Spectrum Quadrant Pipelines & 20 Individual Artistic Shader Looks (SceneGraph2_1–2_5).
  const spectrumPass = createSpectrumPass();
  composer.addPass(spectrumPass.pass);
  let effectsCompiled = false;
  // (The same as the passes' own full-screen triangle: a position and uv, no normals, or each shader would be another.)
  const quad = new THREE.BufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
  quad.setAttribute("uv", new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  return {
    composer,
    setSize(width: number, height: number, pixelRatio: number) {
      // The canvas follows too, so the last passes don't paint more pixels than the effects were drawn at.
      renderer.setPixelRatio(pixelRatio);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      const w = Math.max(1, Math.round(width * pixelRatio)), h = Math.max(1, Math.round(height * pixelRatio));
      facingTarget.setSize(w, h);
      if (ao) ao.uniforms.texel.value.set(1 / w, 1 / h);
      grade.uniforms.texel.value.set(1 / w, 1 / h);
      paintPass.uniforms.texel.value.set(1 / w, 1 / h);
      paintPass.uniforms.scale.value = Math.max(1, h / 820); // (strokes the same size on any screen)
      ink.uniforms.texel.value.set(1 / w, 1 / h);
      // About one CSS pixel of line, a touch more on sharp screens.
      ink.uniforms.width.value = Math.max(1.6, pixelRatio * 1.5);
      cinemaPass.setSize(width, height, pixelRatio);
      volumetricFog.setSize(w, h);
      vanGoghPass.setSize(w, h);
      artPass.setSize(width, height, pixelRatio);
      spectrumPass.setSize(width, height, pixelRatio);
    },
    render(time: number, look: {
      night: boolean; glow?: { strength: number; radius: number; threshold: number }; ink?: { strength: number; color: THREE.Color; fadeNear: number; fadeFar: number; paper: THREE.Color; drawn?: number; clean?: boolean };
      /** The lens: where the camera focuses and how deep the sharp zone is; the sun's place on screen, its color, how strong its rays. */
      lens?: { focus: number; range: number; sun: THREE.Vector2 | null; sunColor: THREE.Color; rays: number; /** false: sharp throughout */ blur?: boolean; aperture?: number; bokehPop?: number };
      /** The light's color, for the split toning of the highlights (linear). */
      light?: THREE.Color;
      /** Watercolor: how much of the picture is painted in washes (0 to 1). */
      wash?: number;
      /** Painted (the robots' open field): gouache (0) by day to oil (1) at sunset. Absent: not painted. */
      paint?: { oil: number };
      /** Van Gogh living impasto canvas pass (WebGPU 512x512 linen/bristle atlas + framed still-life vignette). */
      vanGogh?: Omit<VanGoghOptions, "time" | "night">;
      /** Post-processing volumetric 3D cloud/smoke fog (World-Space Ray-Cylinder + 3D Tri-Noise + JBU). */
      fog?: {
        kind: VolumetricFogKind;
        groundY: number;
        fogCenter: THREE.Vector3;
        worldTurn: number;
        fogHeight: number;
        fogRadius: number;
        cloudScale: number;
        subjectPos: THREE.Vector3;
        clearRadius: number;
        sunDirWorld: THREE.Vector3;
        fogColor: THREE.Color;
        shadowColor: THREE.Color;
      };
      /** Cinematic photography, 360-degree volumetric god rays & atmospheric GI, and depth-occluded optical lens flare. */
      cinema?: { mode?: CinemaLook; flare?: number; volumetric?: number; sun: THREE.Vector2 | null; sunVis?: number; rayVis?: number; sunDirWorld?: THREE.Vector3; sunColor: THREE.Color };
      /** Real-time art modes: ASCII, Pixel, ASCII+Pixel fusion, and/or Broken Glass fracture refraction. */
      art?: { mode: ArtMode; glass: boolean; glassProgress?: number };
      /** Camera-locked 4-slice multi-spectrum quadrant pipelines & 20 individual aesthetic looks (SceneGraph2_1–2_5). */
      spectrum?: { mode: SpectrumMode; soloSlice?: number };
    }) {
      const wash = look.wash ?? 0;
      paintPass.enabled = !!look.paint && !look.vanGogh;
      if (look.paint && !look.vanGogh) paintPass.uniforms.oil.value = look.paint.oil;
      vanGoghPass.update(look.vanGogh ? { ...look.vanGogh, time, night: look.night } : undefined);
      grade.uniforms.wash.value = wash;
      if (look.light) {
        // (Normalized, so it only tints: it never darkens or brightens.)
        const c = grade.uniforms.highlight.value.copy(look.light).convertLinearToSRGB(), m = Math.max(c.r, c.g, c.b, 1e-3);
        c.multiplyScalar(1 / m);
      }
      grade.uniforms.time.value = time % 10;
      if (ao && ao.enabled) {
        ao.uniforms.near.value = camera.near;
        ao.uniforms.far.value = camera.far;
      }
      const toon = look.ink?.strength ?? 0;
      if (lens) {
        // Reads depth from `scenePass.depthTexture` (independent of GTAO), so bokeh & sun rays stay ON even if AO drops!
        // Skip the heavy 30-tap bokeh pass on crisp scenes with no blur/rays (e.g., papercraft) for big laptop FPS savings!
        const needsLens = Boolean(look.lens && (look.lens.blur !== false || (look.lens.rays ?? 0) > 0.002));
        const on = needsLens && toon === 0 && wash === 0;
        lens.enabled = on;
        if (on && look.lens) {
          lens.focus = look.lens.focus; lens.range = look.lens.range;
          lens.blurOn = look.lens.blur !== false;
          lens.aperture = look.lens.aperture ?? 1;
          lens.bokehPop = look.lens.bokehPop ?? 0;
          lens.sun = look.lens.sun; lens.rays = look.lens.rays;
          lens.sunColor.copy(look.lens.sunColor);
        }
      }
      // Toon fades into its paper at the edges instead of darkening.
      // (Clean mesh toon, in the toon room, has no paper at all.)
      const clean = look.ink?.clean ? toon : 0;
      grade.uniforms.vignette.value = (look.night ? 0.42 : 0.3) * (1 - toon * 0.85 + clean * 0.45);
      grade.uniforms.paper.value = Math.max(toon - clean, wash * 0.85);
      grade.uniforms.paperLift.value = look.night ? 0.15 : 1;
      if (look.ink) grade.uniforms.paperTint.value.copy(look.ink.paper).convertLinearToSRGB();
      // Drawn: the darkest paint goes the ink's deep blue, not a painter's brown.
      // (and its paper is a cool clean white, not a painter's cream).
      const drawn = (look.ink?.drawn ?? 0) > 0;
      grade.uniforms.paperDark.value.setRGB(...(drawn ? [0.1, 0.09, 0.32] as const : [0.17, 0.115, 0.095] as const));
      grade.uniforms.paperWarm.value.set(...(drawn ? [0.99, 1.0, 1.005] as const : [1.02, 1.0, 0.97] as const));
      // Toon is clean paint: no grain; photoreal keeps a whisper-quiet anti-banding dither (zero flicker).
      grade.uniforms.grain.value = 0.006 * (1 - toon) * (look.paint ? 0.3 : 1);
      grade.uniforms.curve.value = 0.22 - toon * 0.06;
      ink.enabled = toon > 0;
      if (look.ink && toon > 0) {
        ink.uniforms.strength.value = toon;
        ink.uniforms.pure.value = look.ink.drawn ?? 0;
        ink.uniforms.steady.value = look.ink.clean ? 1 : 0;
        ink.uniforms.ink.value.copy(look.ink.color);
        ink.uniforms.near.value = camera.near; ink.uniforms.far.value = camera.far;
        ink.uniforms.fadeNear.value = look.ink.fadeNear; ink.uniforms.fadeFar.value = look.ink.fadeFar;
        drawFacing();
      }
      bloom.strength = (look.glow?.strength ?? (look.night ? 0.46 : 0.34)) * BLOOM_R187;
      bloom.radius = look.glow?.radius ?? 0.42;
      // Soft-knee optical bloom restores lush velvety sunlight radiance on flower petals without blowing out white paper.
      bloom.threshold = look.glow?.threshold ?? (look.night ? 0.92 : 1.08);
      // Night: a star-filter glint on flames, bulbs, fireflies and the moon.
      glint.enabled = look.night;
      glint.threshold = look.glow ? look.glow.threshold * 1.2 : 3.3;
      glint.strength = 0.08 * (1 - toon * 0.4);
      volumetricFog.update(look.fog ? { ...look.fog, time, camera, night: look.night } : undefined);
      cinemaPass.update({
        mode: look.cinema?.mode,
        flare: look.cinema?.flare ?? 0,
        volumetric: look.cinema?.volumetric ?? 0,
        lite: Boolean(options.lite),
        time,
        sun: look.cinema?.sun ?? null,
        sunVis: look.cinema?.sunVis ?? 0,
        rayVis: look.cinema?.rayVis ?? 0,
        sunDirWorld: look.cinema?.sunDirWorld,
        camera,
        sunColor: look.cinema?.sunColor ?? grade.uniforms.highlight.value,
        night: look.night,
      });
      artPass.update({ time, mode: look.art?.mode ?? "none", glass: Boolean(look.art?.glass), glassProgress: look.art?.glassProgress ?? 1, night: look.night });
      const specMode = look.spectrum?.mode;
      const specNight = look.night || Boolean(specMode && specMode !== "sumie" && specMode !== "manga" && specMode !== "ukiyoe");
      spectrumPass.update({ time, mode: specMode, soloSlice: look.spectrum?.soloSlice ?? -1, night: specNight });
      composer.render();
    },
    /** Turns off only heavy GTAO shading if a device genuinely struggles — keeps bokeh, bloom, glints & cinema looks alive! */
    dropAO() { dropped = true; if (ao) ao.enabled = false; },
    /** Skips ambient occlusion for a scene that doesn't need it (unless it was already dropped for speed). */
    useAO(on: boolean) { if (ao) ao.enabled = on && !dropped; },
    /**
     * Compiles every material in the scene, hidden ones included, in the background (the browser compiles them in
     * parallel instead of freezing on the first frame that draws them). The scene is drawn into the effects' buffer,
     * never straight to the screen, and three builds a different shader for each (tone mapping and colour space are
     * left to the last pass), so the buffer is bound while compiling or every shader would be the wrong one.
     */
    precompile(object: THREE.Object3D = scene) {
      const was = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(scenePass?.target ?? composer.readBuffer);
        const waits = [renderer.compileAsync(object, camera, scene)];
        // The effects' own shaders too, the first time (they never change): each on a stand-in quad, in a buffer, except
        // the last pass, which draws to the screen. Otherwise the first picture still froze on them.
        if (!effectsCompiled) {
          effectsCompiled = true;
          // (The output pass picks its shader's settings on its first draw: they're set now as it will set them.)
          output.material.defines = { ...(THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer ? { SRGB_TRANSFER: "" } : {}), ...(TONE_DEFINES[renderer.toneMapping] ? { [TONE_DEFINES[renderer.toneMapping]!]: "" } : {}) };
          const last = composer.passes[composer.passes.length - 1];
          const inBuffer = new THREE.Scene(), onScreen = new THREE.Scene();
          for (const pass of composer.passes) for (const m of passMaterials(pass)) (pass === last ? onScreen : inBuffer).add(new THREE.Mesh(quad, m));
          waits.push(renderer.compileAsync(inBuffer, camera));
          renderer.setRenderTarget(null);
          waits.push(renderer.compileAsync(onScreen, camera));
        }
        return Promise.all(waits).then(() => object, () => object);
      } finally { renderer.setRenderTarget(was); }
    },
    dispose() { composer.dispose(); target.dispose(); scenePass?.dispose(); ao?.dispose(); lens?.dispose(); sanitize.dispose(); volumetricFog.dispose(); vanGoghPass.dispose(); bloom.dispose(); glint.dispose(); grade.dispose(); cinemaPass.dispose(); artPass.dispose(); spectrumPass.dispose(); ink.dispose(); facingTarget.depthTexture?.dispose(); facingTarget.dispose(); facingMaterial.dispose(); quietMaterial.dispose(); cutFacing.forEach(m => m.dispose()); quad.dispose(); },
  };
}

/** The output pass's define for each tone mapping (as OutputPass sets them). */
const TONE_DEFINES: Partial<Record<THREE.ToneMapping, string>> = {
  [THREE.LinearToneMapping]: "LINEAR_TONE_MAPPING", [THREE.ReinhardToneMapping]: "REINHARD_TONE_MAPPING", [THREE.CineonToneMapping]: "CINEON_TONE_MAPPING",
  [THREE.ACESFilmicToneMapping]: "ACES_FILMIC_TONE_MAPPING", [THREE.AgXToneMapping]: "AGX_TONE_MAPPING", [THREE.NeutralToneMapping]: "NEUTRAL_TONE_MAPPING", [THREE.CustomToneMapping]: "CUSTOM_TONE_MAPPING",
};
/** Every material an effects pass keeps (its own fields, and lists of them), to compile ahead of its first use. */
function passMaterials(pass: object) {
  const found = new Set<THREE.Material>();
  for (const value of Object.values(pass)) for (const v of Array.isArray(value) ? value : [value]) if (v instanceof THREE.Material) found.add(v);
  return found;
}

/**
 * A photo studio's seamless sweep: the floor running back, curving up in a wide cove and on up into the wall behind the
 * subject, so floor and wall are one sheet with no corner. In floor space (y = 0 is the floor), facing +z, the wall
 * `back` behind the middle; wide and tall enough to fill the view at any turn, zoom or tilt.
 */
export function studioSweep(back = 3.7, cove = 1.9, width = 64, height = 18, front = 30) {
  const profile: [number, number][] = []; // (z, y) from the front of the floor to the top of the wall
  for (let i = 0; i <= 8; i++) profile.push([front - (front - (cove - back)) * (i / 8), 0]);
  for (let i = 1; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 0.5;
    profile.push([-back + cove - Math.sin(a) * cove, cove - Math.cos(a) * cove]);
  }
  for (let i = 1; i <= 8; i++) profile.push([-back, cove + (height - cove) * (i / 8)]);
  const across = 16, pos: number[] = [], index: number[] = [];
  for (const [z, y] of profile) for (let i = 0; i <= across; i++) pos.push((i / across - 0.5) * width, y, z);
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < across; i++) {
    const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Light from the scene's own world (image-based lighting): its sky (the same dome, in the same colors), the ground under
 * it (grass, a stone floor, the studio's wall) and its sun or moon, captured into a prefiltered environment map that
 * lights and reflects in everything, the way a game's reflection probe captures its sky. A pink sunset lights the petals
 * pink from every side, a night lights them a cool deep blue, glass and satin and water reflect the real sky. Indoors
 * (a bouquet on its stand, the studio) two soft boxes hang above, as a photographer's lights, for the highlights that make
 * petals, satin and glass read as real. Captured once whenever the scene changes, never per frame.
 */
export function createSkyLight(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const world = new THREE.Scene();
  const sky = createSky();
  sky.mesh.scale.setScalar(0.5); // (inside the capture camera's far plane)
  world.add(sky.mesh);
  const groundMaterial = new THREE.MeshBasicMaterial({ color: "#808080", side: THREE.DoubleSide });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(28, 48).rotateX(-Math.PI / 2), groundMaterial);
  ground.position.y = -1.2;
  const sunMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), sunMaterial);
  // The studio's soft boxes: a big one above and to the left of the viewer (the key's side), a smaller fill to the right.
  const boxMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide });
  const softBoxes = new THREE.Group();
  for (const [x, y, z, w, h, k] of [[-5, 7, 6, 6, 4, 1], [7, 4, 4, 3, 3, 0.45], [0, 9, -2, 5, 3, 0.55]] as const) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), k === 1 ? boxMaterial : new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); softBoxes.add(panel);
  }
  // The studio's own wall, all round below the soft boxes, when there is one.
  const wallMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.BackSide });
  const wall = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), wallMaterial);
  world.add(ground, sun, softBoxes, wall);
  let texture: THREE.Texture | null = null;
  return {
    /**
     * Captures the world for `look`. ground: the floor's color (linear). indoor: soft boxes overhead. studio: the studio's
     * wall color. sunlight: how bright the sun's disc is in the capture (its highlight in glossy things).
     */
    capture(look: SkyLook, groundColor: THREE.Color, o: { indoor: boolean; studio?: string; sunlight: number }) {
      sky.set(look, true);
      groundMaterial.color.copy(groundColor);
      const dir = new THREE.Vector3(...look.glowDir).normalize();
      sun.position.copy(dir).multiplyScalar(22);
      sun.scale.setScalar(look.stars > 0.5 ? 0.9 : 1.3);
      sunMaterial.color.set(look.glow).multiplyScalar(o.sunlight);
      softBoxes.visible = o.indoor;
      boxMaterial.color.setScalar(look.stars > 0.5 ? 1.2 : 3.2);
      wall.visible = !!o.studio;
      if (o.studio) wallMaterial.color.set(o.studio);
      const next = pmrem.fromScene(world, 0.035, 0.1, 60).texture;
      texture?.dispose();
      texture = next;
      return next;
    },
    dispose() {
      texture?.dispose(); pmrem.dispose(); sky.dispose();
      for (const m of [ground, sun, wall]) m.geometry.dispose();
      softBoxes.children.forEach(p => { (p as THREE.Mesh).geometry.dispose(); ((p as THREE.Mesh).material as THREE.Material).dispose(); });
      groundMaterial.dispose(); sunMaterial.dispose(); boxMaterial.dispose(); wallMaterial.dispose();
    },
  };
}
