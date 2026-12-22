// Real-time cinematic photography, 360-degree 3D world-space volumetric light shafts + atmospheric GI,
// depth-occluded crepuscular god rays, and depth-occluded optical lens flare (works by day, sunset, dawn, AND night moonlight!):
//  · 360-degree World-Space Volumetric God Rays & Atmospheric GI: reconstructs exact 3D world positions from `tDepth`
//    and marches along each pixel's 3D view ray (stopping strictly at solid foreground surfaces!), combining dual-lobe
//    Henyey-Greenstein + Rayleigh scattering with slanted light-aligned 3D shafts & altitude mist so diagonal sunbeams
//    (or cool silver-blue moonbeams at night) and directional GI stay alive at ANY camera angle (0, 45, 90 sideways, 180).
//  · Screen-Space Crepuscular Silhouette Rays (GPU Gems 3): IGN-dithered radial depth-occlusion raymarch streaming fine
//    shafts out from behind petals, leaves, and trees across wide oblique angles — never cutting through solid objects.
//  · Depth-Occluded Multi-Element Optical Lens Flare: 13-tap depth test on the sun/moon disc so aperture starbursts,
//    ciliary corona, anamorphic streak, and iris ghosts naturally extinguish when blocked by a flower and bloom at the edge.
import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { CinemaLook } from "@/lib/flower-spec";

const MODE_ID: Record<CinemaLook, number> = { golden: 1, film: 2, moody: 3 };

const CinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uHasDepth: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uTime: { value: 0 },
    uMode: { value: 0 },      // 0: natural (volumetric/flare only), 1: golden, 2: film, 3: moody
    uFlare: { value: 0 },     // 0..1.4 optical camera lens flare strength
    uVolumetric: { value: 0 }, // 0..1.4 360-degree world-space volumetric shafts & atmospheric GI strength
    uLite: { value: 0 },      // 1 on mobile/low-memory tier for silky 60fps execution
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVis: { value: 0 },    // tight 0..1 screen-space visibility for optical camera flare
    uRayVis: { value: 0 },    // wider 0..1 oblique visibility for screen-space crepuscular silhouette shafts
    uSunColor: { value: new THREE.Color("#ffd996") },
    uSunDirWorld: { value: new THREE.Vector3(0, 0.3, -1) },
    uCamPos: { value: new THREE.Vector3(0, 1, 4) },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float uHasDepth;
    uniform vec2 uResolution;
    uniform vec2 uTexel;
    uniform float uTime;
    uniform float uMode;
    uniform float uFlare;
    uniform float uVolumetric;
    uniform float uLite;
    uniform vec2 uSun;
    uniform float uSunVis;
    uniform float uRayVis;
    uniform vec3 uSunColor;
    uniform vec3 uSunDirWorld;
    uniform vec3 uCamPos;
    uniform mat4 uInvProj;
    uniform mat4 uCamWorld;
    uniform float uNight;
    varying vec2 vUv;

    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 hash32(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yxz + 33.33);
      return fract((p3.xxy + p3.yzz) * p3.zyx);
    }

    // Interleaved Gradient Noise for band-free volumetric raymarching
    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    // Smooth 2D value noise for organic 3D slanted volumetric sunbeam / moonbeam curtains
    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
        mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    vec3 rgb2hsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      float e = 1.0e-10;
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }

    // Henyey-Greenstein atmospheric scattering phase function (physically accurate forward + side scatter!)
    float hgPhase(float cosTheta, float g) {
      float g2 = g * g;
      float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.08);
      return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
    }

    // Returns 1.0 when the pixel at uv is unobstructed open sky, 0.0 when blocked by solid 3D geometry.
    float isSkyAt(vec2 uv) {
      if (uHasDepth < 0.5) return 1.0;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
      return step(0.99985, texture2D(tDepth, uv).x);
    }

    // Measures how much of the 3D sun/moon disc is unoccluded by foreground flowers/trees via a 13-tap depth disc.
    float measureSunOpen(vec2 sunUv, vec2 invAspect) {
      if (uHasDepth < 0.5) return 1.0;
      float openSum = isSkyAt(sunUv) * 2.0;
      float weightSum = 2.0;
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 1.5707963 + 0.3927;
        vec2 off = vec2(cos(a), sin(a)) * 0.012 * invAspect;
        openSum += isSkyAt(sunUv + off) * 1.2;
        weightSum += 1.2;
      }
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853981;
        vec2 off = vec2(cos(a), sin(a)) * 0.026 * invAspect;
        openSum += isSkyAt(sunUv + off) * 0.85;
        weightSum += 0.85;
      }
      return smoothstep(0.06, 0.82, openSum / weightSum);
    }

    // 360-DEGREE 3D WORLD-SPACE VOLUMETRIC SHAFTS & ATMOSPHERIC GLOBAL ILLUMINATION:
    // Reconstructs exact 3D world position from tDepth and integrates light-aligned slanted volumetric shafts +
    // Mie/Rayleigh directional atmospheric bounce strictly through the open air volume BEFORE hitting solid surfaces.
    // Works at ANY camera angle (facing the sun/moon, 90 degrees sideways, or looking away) in both Day & Night!
    vec3 worldVolumetricGI(vec2 uv, float rawD, vec3 lightTint) {
      if (uHasDepth < 0.5 || uVolumetric < 0.005) return vec3(0.0);

      bool isSky = rawD >= 0.99985;
      vec4 ndc = vec4(uv * 2.0 - 1.0, isSky ? 0.996 : rawD * 2.0 - 1.0, 1.0);
      vec4 viewP = uInvProj * ndc;
      float invW = 1.0 / max(abs(viewP.w), 1e-5);
      vec3 viewPos = viewP.xyz * (viewP.w < 0.0 ? -invW : invW);
      vec3 worldPos = (uCamWorld * vec4(viewPos, 1.0)).xyz;

      vec3 rayVec = worldPos - uCamPos;
      float maxRange = 40.0;
      float rayDist = isSky ? maxRange : min(length(rayVec), maxRange);
      vec3 rayDir = normalize(rayVec + vec3(1e-5));
      vec3 sunW = normalize(uSunDirWorld + vec3(1e-5));

      // Dual-lobe Mie + Rayleigh atmospheric phase: luminous forward scatter AND real 90-degree sideways scatter!
      float cosTheta = dot(rayDir, sunW);
      float mieForward = hgPhase(cosTheta, 0.56);
      float mieSide = hgPhase(cosTheta, 0.14);
      float rayleigh = 0.06 * (1.0 + cosTheta * cosTheta);
      float phase = mieForward * 0.95 + mieSide * 1.15 + rayleigh * 1.35;

      // Orthonormal light-space plane perpendicular to the 3D sun/moon rays so volumetric shafts slant along sunW!
      vec3 refUp = abs(sunW.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 lRight = normalize(cross(refUp, sunW));
      vec3 lUp = cross(sunW, lRight);

      // Marches strictly from camera to surface (rayDist): close foreground rose (rayDist ~ 3m) gets almost zero
      // beam overlay while the misty meadow, trees, and sky behind it (rayDist ~ 14..40m) glow with slanted 3D shafts!
      int steps = uLite > 0.5 ? 10 : 18;
      float fSteps = float(steps);
      float stepLen = rayDist / fSteps;
      float jitter = ign(gl_FragCoord.xy + vec2(3.7, 11.3));
      float drift = uTime * 0.035;

      float shaftAcc = 0.0;
      float giAcc = 0.0;
      for (int i = 0; i < 18; i++) {
        if (i >= steps) break;
        float t = (float(i) + jitter) * stepLen;
        vec3 wp = uCamPos + rayDir * t;

        // Ground-hugging atmospheric mist density (richest hovering over meadow grass & trees, thinning high in sky)
        float heightFog = exp(-max(0.0, wp.y + 0.65) * (uNight > 0.5 ? 0.14 : 0.16));
        // Distance fade-in so rays never wash out right against the camera lens
        float nearClear = smoothstep(2.2, 8.5, t);
        float density = heightFog * nearClear;

        // Project 3D sample onto light-space plane -> authentic slanted crepuscular curtains parallel to sun/moon rays!
        vec2 lp = vec2(dot(wp, lRight), dot(wp, lUp));
        float n1 = vnoise(lp * 0.22 + vec2(drift, -drift * 0.35));
        float n2 = vnoise(lp * 0.48 - vec2(drift * 0.6, drift * 0.2));
        float beamCurtain = smoothstep(0.32, 0.84, n1 * 0.66 + n2 * 0.34);

        // Exponential beer-lambert transmittance through the air column
        float trans = exp(-t * 0.028);
        shaftAcc += beamCurtain * density * trans * stepLen;
        giAcc += density * trans * stepLen;
      }

      // Normalize integration & blend directional atmospheric GI bounce (stronger on the sun/moonward half of any view!)
      float shaftNorm = shaftAcc * 0.036 * phase;
      float sideGI = (0.38 + 0.62 * smoothstep(-0.45, 0.85, cosTheta)) * (giAcc * 0.014);
      // Warm golden-amber atmospheric bounce by day/sunset, ethereal silver-blue moonlit mist bounce at night!
      vec3 giTint = uNight > 0.5
        ? mix(vec3(0.56, 0.70, 1.0), lightTint, 0.42)
        : mix(lightTint, vec3(1.0, 0.84, 0.60), 0.38);

      float nightScale = uNight > 0.5 ? 0.82 : 1.0;
      // Foreground solid pixels softly wrap only the thin ambient air in front of them; open sky/background gets full volume!
      float fgGate = isSky ? 1.0 : mix(0.22, 1.0, smoothstep(2.5, 16.0, rayDist));
      return (lightTint * shaftNorm * 1.35 + giTint * sideGI * 0.85) * uVolumetric * nightScale * fgGate;
    }

    // Screen-space GPU Gems 3 volumetric crepuscular silhouette rays streaming out from behind petals, leaves & trees!
    float screenCrepuscularRays(vec2 uv, vec2 sunUv, vec2 aspect, float hereDepth) {
      if (uHasDepth < 0.5) {
        float d = length((uv - sunUv) * aspect);
        return exp(-d * 2.6) * 0.32;
      }
      float jitter = ign(gl_FragCoord.xy);
      int steps = uLite > 0.5 ? 18 : 34;
      float fSteps = float(steps);
      // Clamp ray step length gracefully when sun is off-screen so oblique side-rays stream smoothly from the edge!
      vec2 toSun = sunUv - uv;
      float toLen = length(toSun);
      vec2 marchVec = toLen > 1.15 ? toSun * (1.15 / toLen) : toSun;
      vec2 delta = marchVec * (0.94 / fSteps);
      vec2 cur = uv + delta * jitter;
      float acc = 0.0;
      float decay = 1.0;
      for (int i = 0; i < 34; i++) {
        if (i >= steps) break;
        cur += delta;
        if (cur.x < 0.0 || cur.x > 1.0 || cur.y < 0.0 || cur.y > 1.0) break;
        float sky = step(0.99985, texture2D(tDepth, cur).x);
        float dist = length((cur - sunUv) * aspect);
        float scatter = exp(-dist * 1.85) + 0.35 * exp(-dist * 4.8);
        acc += sky * scatter * decay;
        decay *= (uLite > 0.5 ? 0.925 : 0.958);
      }
      float rawShaft = acc / fSteps;
      float hereSky = step(0.99985, hereDepth);
      float farHaze = smoothstep(0.96, 0.9998, hereDepth);
      float occFactor = mix(mix(0.10, 0.58, farHaze), 1.0, hereSky);
      return rawShaft * occFactor;
    }

    // Soft 6-blade hexagonal iris aperture SDF (authentic camera lens bokeh ghost shape)
    float hexIris(vec2 p, float r) {
      p = abs(p);
      float d = max(dot(p, normalize(vec2(1.0, 1.73205))), p.x);
      return smoothstep(r, r * 0.62, d) * (0.65 + 0.35 * smoothstep(r * 0.45, r * 0.92, d));
    }

    // Soft 9-tap bright-pass halation gather (auto-skipped on lite devices to preserve 60fps!)
    vec3 gatherHalation(vec2 uv, float spread, float thresh) {
      vec3 result = vec3(0.0);
      if (uLite > 0.5) {
        vec3 s = texture2D(tDiffuse, uv).rgb;
        result = s * smoothstep(thresh, thresh + 0.35, luma(s));
      } else {
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = -1; i <= 1; i++) {
          for (int j = -1; j <= 1; j++) {
            vec2 off = vec2(float(i), float(j)) * uTexel * spread;
            vec3 s = texture2D(tDiffuse, clamp(uv + off, 0.001, 0.999)).rgb;
            float b = smoothstep(thresh, thresh + 0.35, luma(s));
            float w = (i == 0 && j == 0) ? 2.0 : (abs(i) + abs(j) == 1 ? 1.2 : 0.7);
            acc += s * b * w;
            wSum += w;
          }
        }
        result = acc / wSum;
      }
      return result;
    }

    // Multi-element camera lens flare (ONLY appears in proportion to true unoccluded sun/moon visibility sunOpen!)
    vec3 opticalLensFlare(vec2 uv, vec2 sunUv, vec2 aspect, vec3 tint, float sunOpen) {
      vec2 d = (uv - sunUv) * aspect;
      float dist = length(d);
      float angle = atan(d.y, d.x + 1e-6);

      float spikes = pow(max(abs(cos(angle * 3.0 + 0.25)), 1e-4), 26.0) * exp(-dist * 6.2);
      float microSpikes = pow(max(abs(cos(angle * 6.0 - 0.15)), 1e-4), 40.0) * exp(-dist * 8.5) * 0.4;
      vec3 outCol = tint * (spikes * 0.26 + microSpikes * 0.14);

      float ringR = uNight > 0.5 ? 0.21 : 0.24;
      float rr = (dist - (ringR + 0.012)) * 30.0;
      float rg = (dist - ringR) * 30.0;
      float rb = (dist - (ringR - 0.012)) * 30.0;
      vec3 rainbow = vec3(exp(-(rr * rr)), exp(-(rg * rg)), exp(-(rb * rb)));
      outCol += rainbow * (uNight > 0.5 ? 0.04 : 0.055);

      float streak = exp(-abs(uv.y - sunUv.y) * 28.0) * exp(-abs(uv.x - sunUv.x) * 2.4);
      outCol += mix(tint, vec3(0.72, 0.88, 1.0), uNight > 0.5 ? 0.65 : 0.22) * streak * 0.15;

      vec2 axis = vec2(0.5) - sunUv;
      vec2 g1 = (uv - (sunUv + axis * 0.58)) * aspect;
      outCol += mix(tint, vec3(1.0, 0.78, 0.42), 0.5) * hexIris(g1, 0.052) * 0.11;
      vec2 g2 = (uv - (sunUv + axis * 1.24)) * aspect;
      outCol += vec3(0.42, 0.92, 0.86) * hexIris(g2, 0.082) * 0.09;

      if (uLite < 0.5) {
        vec2 g3 = (uv - (sunUv + axis * 0.92)) * aspect;
        outCol += vec3(1.0, 0.56, 0.78) * smoothstep(0.030, 0.008, length(g3)) * 0.095;
        vec2 g4 = (uv - (sunUv + axis * 1.66)) * aspect;
        float r4 = length(g4);
        float ring4 = smoothstep(0.14, 0.105, r4) * smoothstep(0.06, 0.12, r4);
        outCol += mix(vec3(0.72, 0.62, 1.0), tint, 0.45) * (hexIris(g4, 0.125) * 0.06 + ring4 * 0.075);
      }

      return outCol * sunOpen;
    }

    void main() {
      vec4 orig = texture2D(tDiffuse, vUv);
      if (uMode < 0.5 && uFlare < 0.01 && uVolumetric < 0.005) {
        gl_FragColor = orig;
        return;
      }

      float aspectX = uResolution.x / max(uResolution.y, 1.0);
      vec2 aspect = vec2(aspectX, 1.0);
      vec2 invAspect = vec2(1.0 / max(aspectX, 0.01), 1.0);
      vec2 centered = (vUv - 0.5) * vec2(1.08, 1.0);
      float rad = length(centered);
      vec3 col = orig.rgb;
      vec3 flareTint = uNight > 0.5
        ? mix(vec3(0.72, 0.84, 1.0), uSunColor, 0.35)
        : mix(vec3(1.0, 0.86, 0.58), uSunColor, 0.45);

      // Subtle optical edge chromatic dispersion on real cinema lenses (full tier only)
      if (uMode > 0.5 && uLite < 0.5) {
        float ca = smoothstep(0.28, 0.85, rad) * (uMode < 1.5 ? 1.25 : 0.85);
        if (ca > 0.01) {
          vec2 dir = normalize(centered + 1e-5) * uTexel * ca;
          col.r = texture2D(tDiffuse, clamp(vUv + dir, 0.001, 0.999)).r;
          col.b = texture2D(tDiffuse, clamp(vUv - dir, 0.001, 0.999)).b;
        }
      }

      float hereDepth = uHasDepth > 0.5 ? texture2D(tDepth, vUv).x : 1.0;

      // 360-DEGREE 3D WORLD-SPACE VOLUMETRIC SHAFTS & ATMOSPHERIC GI (day, sunset, dawn, AND night moonlight — EVERY angle!)
      if (uVolumetric > 0.005) {
        col += worldVolumetricGI(vUv, hereDepth, flareTint);
      }

      float sunOpen = (uSunVis > 0.001 && (uFlare > 0.01 || (uMode > 0.5 && uMode < 1.5)))
        ? measureSunOpen(uSun, invAspect)
        : 0.0;

      // =========================================================================
      // MODE 1: GOLDEN HOUR VOLUMETRIC GOD RAYS & DREAMY ANAMORPHIC BOKEH
      // =========================================================================
      if (uMode > 0.5 && uMode < 1.5) {
        vec3 hal = gatherHalation(vUv, 9.5, 0.58);

        float lum = luma(col);
        col = pow(max(col, vec3(1e-5)), vec3(1.12));
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.26);
        vec3 shadowLift = uNight > 0.5 ? vec3(0.035, 0.045, 0.095) : vec3(0.045, 0.034, 0.020);
        col += shadowLift * (1.0 - smoothstep(0.0, 0.4, lum));
        col *= mix(vec3(0.92, 0.90, 0.86), uNight > 0.5 ? vec3(0.95, 0.98, 1.06) : vec3(1.08, 1.01, 0.88), smoothstep(0.22, 0.85, lum));

        col += hal * flareTint * (uNight > 0.5 ? 0.22 : 0.19);

        if (uRayVis > 0.001) {
          float volShafts = screenCrepuscularRays(vUv, uSun, aspect, hereDepth);
          float dist = length((vUv - uSun) * aspect);
          float sunVeil = exp(-dist * 2.2) * sunOpen * (uNight > 0.5 ? 0.12 : 0.18) * uSunVis;
          col += flareTint * (volShafts * (uNight > 0.5 ? 0.52 : 0.72) * uRayVis + sunVeil);
        }

        float vig = smoothstep(0.96, 0.22, rad);
        col *= mix(0.48, 1.0, vig);
        float gr = (hash12(gl_FragCoord.xy) - 0.5) * 0.014;
        col += gr;
      }
      // =========================================================================
      // MODE 2: 35MM ANALOG FILM GRAIN, WARM HALATION & MATTE VIOLET-CHARCOAL SHADOWS
      // =========================================================================
      else if (uMode > 1.5 && uMode < 2.5) {
        vec3 hal = gatherHalation(vUv, 9.0, 0.76);
        float lum = luma(col);

        col = pow(max(col, vec3(1e-5)), vec3(1.18)) * 0.9;
        col = mix(vec3(luma(col)), col, 0.92);
        col *= mix(vec3(0.94, 0.90, 1.04), vec3(1.08, 1.00, 0.88), smoothstep(0.22, 0.82, lum));
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
        col = clamp(col, 0.0, 1.0);
        vec3 matteBlack = uNight > 0.5 ? vec3(0.072, 0.062, 0.102) : vec3(0.088, 0.072, 0.102);
        col = mix(matteBlack, vec3(0.95, 0.935, 0.91), col);

        col += hal * vec3(1.0, 0.80, 0.52) * 0.22;

        float vig = smoothstep(0.92, 0.16, rad);
        col *= mix(0.50, 1.0, vig);

        float tSeed = floor(uTime * 12.0) * 1.37;
        vec2 px = gl_FragCoord.xy;
        float fineLuma = hash12(px + tSeed) - 0.5;
        float coarseLuma = hash12(floor(px * 0.55) + tSeed + 19.1) - 0.5;
        vec3 chromaGrain = hash32(floor(px * 0.72) + tSeed + 7.3) - 0.5;
        float grainWeight = 1.0 - smoothstep(0.65, 1.0, lum) * 0.45;
        col += (fineLuma * 0.042 + coarseLuma * 0.022) * grainWeight;
        col += chromaGrain * 0.015 * grainWeight;
      }
      // =========================================================================
      // MODE 3: MOODY DARK EDITORIAL LUT (DESATURATED CHARCOAL FOLIAGE + RICH WARM BLOOMS)
      // =========================================================================
      else if (uMode > 2.5) {
        if (uLite < 0.5) {
          vec3 blurTap = (
            texture2D(tDiffuse, clamp(vUv + vec2(uTexel.x * 2.0, 0.0), 0.001, 0.999)).rgb +
            texture2D(tDiffuse, clamp(vUv - vec2(uTexel.x * 2.0, 0.0), 0.001, 0.999)).rgb +
            texture2D(tDiffuse, clamp(vUv + vec2(0.0, uTexel.y * 2.0), 0.001, 0.999)).rgb +
            texture2D(tDiffuse, clamp(vUv - vec2(0.0, uTexel.y * 2.0), 0.001, 0.999)).rgb
          ) * 0.25;
          col = clamp(col + (col - blurTap) * 0.42, 0.0, 1.35);
        }

        vec3 hsv = rgb2hsv(clamp(col, 0.0, 1.0));
        float h = hsv.x;
        float isGreen = smoothstep(0.15, 0.23, h) * (1.0 - smoothstep(0.42, 0.52, h));
        float isWarm = clamp((1.0 - smoothstep(0.09, 0.17, h)) + smoothstep(0.86, 0.95, h), 0.0, 1.0);
        float isCoolBg = smoothstep(0.48, 0.56, h) * (1.0 - smoothstep(0.68, 0.76, h));

        float lum = luma(col);
        vec3 gray = vec3(lum);
        float satKeep = mix(0.72, 0.18, isGreen);
        satKeep = mix(satKeep, 0.34, isCoolBg);
        satKeep = mix(satKeep, 1.14, isWarm * smoothstep(0.15, 0.45, hsv.y));
        col = mix(gray, col, satKeep);

        col = mix(col, col * vec3(0.92, 0.85, 0.80) * 0.72, isGreen * 0.78);
        col = mix(col, col * vec3(0.92, 0.96, 1.0), isCoolBg * 0.55);

        col = mix(col, col * col * (3.0 - 2.0 * col), 0.34);
        col = mix(vec3(0.055, 0.058, 0.068), vec3(0.97, 0.965, 0.955), clamp(col, 0.0, 1.0));

        vec3 hal = gatherHalation(vUv, 7.5, 0.65);
        col += hal * vec3(0.96, 0.94, 0.92) * 0.18;
        float vig = smoothstep(0.92, 0.2, rad);
        col *= mix(0.48, 1.0, vig);
        float gr = (hash12(gl_FragCoord.xy) - 0.5) * 0.016;
        col += gr;
      }

      // =========================================================================
      // DEPTH-OCCLUDED CREPUSCULAR SILHOUETTE RAYS & OPTICAL LENS FLARE (DAY & NIGHT!)
      // =========================================================================
      if ((uMode < 0.5 || uMode > 1.5) && uRayVis > 0.001 && (uFlare > 0.01 || uVolumetric > 0.05)) {
        float rayBoost = max(uFlare, uVolumetric * 0.75);
        float volShafts = screenCrepuscularRays(vUv, uSun, aspect, hereDepth);
        col += flareTint * volShafts * (uNight > 0.5 ? 0.44 : 0.60) * rayBoost * uRayVis;
      }
      if (uFlare > 0.01 && uSunVis > 0.001 && sunOpen > 0.002) {
        vec3 flare = opticalLensFlare(vUv, uSun, aspect, flareTint, sunOpen) * (uFlare * uSunVis);
        col += flare;
      }

      // Soft filmic highlight knee so stacked volumetric shafts + GI + halation never clip harshly or wash out bright petals
      col = col / (vec3(1.0) + max(col - vec3(0.72), vec3(0.0)) * 0.68);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export function createCinemaPass(depthTexture: THREE.DepthTexture | null = null) {
  const pass = new ShaderPass(CinemaShader);
  pass.enabled = false;
  pass.uniforms.tDepth.value = depthTexture;
  pass.uniforms.uHasDepth.value = depthTexture ? 1 : 0;
  return {
    pass,
    setSize(width: number, height: number, pixelRatio: number) {
      const w = Math.max(1, Math.round(width * pixelRatio));
      const h = Math.max(1, Math.round(height * pixelRatio));
      pass.uniforms.uResolution.value.set(w, h);
      pass.uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    update(opts: {
      mode?: CinemaLook;
      flare?: number;
      volumetric?: number;
      lite?: boolean;
      time: number;
      sun: THREE.Vector2 | null;
      sunVis?: number;
      rayVis?: number;
      sunDirWorld?: THREE.Vector3;
      camera?: THREE.Camera;
      sunColor: THREE.Color;
      night: boolean;
    }) {
      const id = opts.mode ? MODE_ID[opts.mode] : 0;
      const sunVis = opts.sun ? THREE.MathUtils.clamp(opts.sunVis ?? 1, 0, 1) : 0;
      const rayVis = opts.sun ? THREE.MathUtils.clamp(opts.rayVis ?? sunVis, 0, 1) : 0;
      const flare = opts.flare ?? 0;
      const volumetric = opts.volumetric ?? 0;
      pass.enabled = id > 0 || flare * Math.max(sunVis, rayVis) > 0.005 || volumetric > 0.005;
      pass.uniforms.uMode.value = id;
      pass.uniforms.uFlare.value = flare;
      pass.uniforms.uVolumetric.value = volumetric;
      pass.uniforms.uSunVis.value = sunVis;
      pass.uniforms.uRayVis.value = rayVis;
      pass.uniforms.uLite.value = opts.lite ? 1 : 0;
      if (!pass.enabled) return;
      pass.uniforms.uTime.value = opts.time;
      pass.uniforms.uNight.value = opts.night ? 1 : 0;
      pass.uniforms.uSunColor.value.copy(opts.sunColor);
      if (opts.sun && (sunVis > 0.001 || rayVis > 0.001)) {
        pass.uniforms.uSun.value.copy(opts.sun);
      }
      if (opts.sunDirWorld) {
        pass.uniforms.uSunDirWorld.value.copy(opts.sunDirWorld);
      }
      if (opts.camera) {
        pass.uniforms.uCamPos.value.copy(opts.camera.position);
        pass.uniforms.uInvProj.value.copy(opts.camera.projectionMatrixInverse);
        pass.uniforms.uCamWorld.value.copy(opts.camera.matrixWorld);
      }
    },
    dispose() {
      pass.dispose();
    },
  };
}
