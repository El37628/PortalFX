import { fragmentOutput, shaderMath } from '@portalfx/renderer/shaders';

export const dimensionalRiftFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform int shapeMode; // 0: diagonal, 1: vertical, 2: jagged
  uniform float progress;
  uniform float aspect;
  uniform float seed;
  uniform float time;
  uniform vec2 origin;
  uniform float direction;
  uniform float roughness;
  uniform float warp;
  uniform float cameraIntensity;
  uniform vec3 rimCore;
  uniform vec3 rimColor;
  uniform vec3 tunnelAccent;
  in vec2 vUv;
  ${shaderMath}

  vec2 segDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float denom = max(dot(ba, ba), 0.0001);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    return vec2(length(pa - ba * h), h);
  }

  float smoothSpineSdf(vec2 p, float halfLen, float halfWidth, float openAmount) {
    vec2 d1, d2, d3;
    float dist;
    float tAlong;
    if (shapeMode == 1) {
      vec2 a = vec2(0.03 * halfLen, -halfLen);
      vec2 m = vec2(-0.045 * halfLen, 0.0);
      vec2 b = vec2(0.02 * halfLen, halfLen);
      d1 = segDist(p, a, m);
      d2 = segDist(p, m, b);
      if (d1.x < d2.x) {
        dist = d1.x;
        tAlong = d1.y * 0.5;
      } else {
        dist = d2.x;
        tAlong = 0.5 + d2.y * 0.5;
      }
    } else if (shapeMode == 2) {
      vec2 p0 = vec2(-0.42, -0.95) * halfLen;
      vec2 p1 = vec2(0.16, -0.24) * halfLen;
      vec2 p2 = vec2(-0.18, 0.28) * halfLen;
      vec2 p3 = vec2(0.38, 0.96) * halfLen;
      d1 = segDist(p, p0, p1);
      d2 = segDist(p, p1, p2);
      d3 = segDist(p, p2, p3);
      dist = d1.x;
      tAlong = d1.y * 0.333;
      if (d2.x < dist) { dist = d2.x; tAlong = 0.333 + d2.y * 0.333; }
      if (d3.x < dist) { dist = d3.x; tAlong = 0.666 + d3.y * 0.334; }
    } else {
      vec2 a = vec2(-0.56, -0.82) * halfLen;
      vec2 m = vec2(0.05, 0.02) * halfLen;
      vec2 b = vec2(0.54, 0.84) * halfLen;
      d1 = segDist(p, a, m);
      d2 = segDist(p, m, b);
      if (d1.x < d2.x) {
        dist = d1.x;
        tAlong = d1.y * 0.5;
      } else {
        dist = d2.x;
        tAlong = 0.5 + d2.y * 0.5;
      }
    }

    float taper = mix(pow(sin(clamp(tAlong, 0.0, 1.0) * FX_PI), 0.72), 1.0, smoothstep(0.55, 1.0, openAmount));
    return dist - halfWidth * taper;
  }

  float spineSdf(vec2 p, float halfLen, float halfWidth, float openAmount, out float base) {
    base = smoothSpineSdf(p, halfLen, halfWidth, openAmount);
    if (abs(base) > 0.20) return base;
    float fbm = fxFbm(p * 8.5 + vec2(time * 0.35, -time * 0.25), seed);
    float ridge = fxRidgeFbm(p * 14.0 - vec2(time * 0.5, time * 0.3), seed + 13.0);
    float irregularity = ((fbm - 0.5) * 0.14 + (ridge - 0.35) * 0.09) * roughness * (0.35 + 0.65 * sin(min(openAmount, 1.0) * FX_PI * 0.5 + 0.3));
    return base + irregularity;
  }

  vec3 sampleTunnel(vec2 p, float openAmount) {
    vec2 camDrift = vec2(sin(time * 1.9 + seed * 0.1), cos(time * 1.4 - seed * 0.07)) * 0.042 * cameraIntensity;
    vec2 tp = (p + camDrift) * (1.0 - 0.16 * cameraIntensity * openAmount);
    float r = max(length(tp), 0.025);
    // Use continuous unit-circle polar vectors (no atan branch-cut seam at ±PI).
    vec2 radialDir = tp / max(length(tp), 0.0001);
    float depth = 0.8 / (r + 0.085) - time * (1.85 + cameraIntensity * 1.45);
    vec2 twistedDir = fxRot(depth * 0.38 - time * 0.55) * radialDir;
    float ribs = fxRidgeFbm(twistedDir * 2.6 + vec2(depth * 0.42, -depth * 0.36), seed + 41.0);
    float nearFilaments = fxRidgeFbm(fxRot(depth * 0.62) * radialDir * 4.4 - vec2(time * 1.4 * direction, depth * 0.85), seed + 61.0);
    vec2 starCoord = tp * 26.0 + twistedDir * (depth * 0.45) - vec2(0.0, time * 0.6);
    vec2 starCell = floor(starCoord);
    vec2 starF = fract(starCoord) - 0.5;
    float starRnd = fxHash(starCell, seed + 11.0);
    float deepStars = step(0.93, starRnd) * smoothstep(0.32, 0.04, length(starF)) * smoothstep(0.05, 0.35, r) * 1.25;
    float fWave = 0.5 + 0.5 * sin(depth * 6.4 + ribs * 3.0 - time * 1.4);
    float fineFilaments = fWave * fWave;
    float nebula = fxFbm(fxRot(-depth * 0.22) * radialDir * 1.9 + vec2(-time * 0.35, depth * 0.28), seed + 79.0);
    float ringWave = 0.5 + 0.5 * sin(depth * 5.1 + ribs * 2.4);
    float coreGlow = exp(-r * 3.8) * 0.52;
    vec3 darkVoid = vec3(0.008, 0.01, 0.028);
    vec3 tunnel = darkVoid
                + tunnelAccent * ((ribs * ribs) * 0.65 + nearFilaments * 0.28 + fineFilaments * 0.2 + ringWave * 0.18 * smoothstep(0.04, 0.45, r) + coreGlow)
                + rimColor * (nebula * 0.38 * smoothstep(0.04, 0.55, r))
                + rimCore * deepStars;
    return tunnel;
  }

  vec3 samplePage(vec2 uv) {
    if (!hasSource) return vec3(0.018, 0.028, 0.046);
    return texture(source, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  }

  void main() {
    vec2 p = (vUv - origin) * vec2(aspect, 1.0);
    p.x *= direction;
    float maxCorner = length(max(origin, vec2(1.0) - origin) * vec2(aspect, 1.0)) + 0.35;

    if (stage == 1) {
      // Arrival: 100% opaque spatial veil tears open along the timeline with feathered rim reveal.
      float clamped = clamp(progress, 0.0, 1.0);
      if (clamped >= 0.999) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float t = smoothstep(0.0, 0.94, clamped);
      float halfLen = mix(0.0, maxCorner * 1.32, smoothstep(0.0, 0.48, t));
      float halfWidth = mix(-0.10, maxCorner * 1.52, pow(t, 1.35));
      float baseS;
      float sdf = spineSdf(p, halfLen, halfWidth, t, baseS);

      float feather = mix(0.024, 0.072, sin(clamped * FX_PI));
      float outsideMask = smoothstep(-feather * 0.45, feather * 0.75, sdf);
      float rimFade = smoothstep(0.0, 0.06, clamped) * (1.0 - smoothstep(0.86, 1.0, clamped));
      if (outsideMask <= 0.001 && rimFade <= 0.001) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float rimBand = exp(-abs(sdf) / 0.026);
      float coronaBand = exp(-max(sdf, 0.0) / 0.042) * smoothstep(-0.03, 0.015, sdf);
      float hotCore = exp(-abs(sdf) / 0.0065);
      float crackle = (rimBand + coronaBand > 0.01)
        ? 0.62 + 0.38 * fxRidgeFbm(p * 21.0 + time * 2.5, seed + 5.0)
        : 0.62;

      vec3 portal = outsideMask > 0.002 ? sampleTunnel(p, t) : vec3(0.0);
      vec3 rawRim = rimColor * (rimBand * 1.3 + coronaBand * 0.36) * crackle + rimCore * hotCore * 1.45;
      vec3 rimGlow = rawRim / (vec3(1.0) + rawRim * 0.28);
      vec3 finalRgb = portal * outsideMask + rimGlow * rimFade;
      float finalAlpha = clamp(max(outsideMask, max(rimBand, coronaBand * 0.55) * rimFade * 0.94), 0.0, 1.0);
      gl_FragColor = vec4(finalRgb, finalAlpha);
      #include <colorspace_fragment>
      return;
    }

    // Stages for outgoing / in-place:
    // 0-18%: hairline tear forms, 18-55%: aperture widens & rim accumulates,
    // 55-85%: tunnel & refraction peak, 85-100%: fills corners (outgoing) or seals back (in-place).
    float openDrive = stage == 0
      ? pow(sin(FX_PI * clamp(progress, 0.0, 1.0)), 1.15)
      : smoothstep(0.0, 0.96, progress);

    if (openDrive <= 0.0005) {
      gl_FragColor = vec4(hasSource ? texture(source, vUv).rgb : vec3(0.018, 0.028, 0.046), 1.0);
      #include <colorspace_fragment>
      return;
    }

    float lenProgress = stage == 0 ? smoothstep(0.0, 0.5, openDrive) : smoothstep(0.0, 0.55, progress);
    float widthProgress = stage == 0 ? pow(openDrive, 1.35) : pow(smoothstep(0.08, 0.96, progress), 1.65);

    float maxHalfLen = stage == 0 ? 0.56 : maxCorner * 1.25;
    float maxHalfWidth = stage == 0 ? 0.24 : maxCorner * 1.38;
    float halfLen = mix(0.08, maxHalfLen, lenProgress);
    float halfWidth = mix(0.002, maxHalfWidth, widthProgress);

    float baseS;
    float sdf = spineSdf(p, halfLen, halfWidth, openDrive, baseS);
    float insideMask = 1.0 - smoothstep(-0.014, 0.018, sdf);
    float rimWide = exp(-abs(sdf) / max(0.028 * (0.4 + 0.6 * openDrive), 0.008));

    // Refracted surrounding webpage with subtle camera zoom/parallax push (smooth analytical normal)
    vec3 pageRgb = vec3(0.0);
    if (insideMask < 0.998) {
      float edgeMargin = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      float edgeDamp = smoothstep(0.0, 0.1, edgeMargin);
      float boundaryField = exp(-max(sdf, 0.0) * 6.5) * warp * openDrive * edgeDamp;
      vec2 grad = vec2(0.0);
      if (boundaryField > 0.005) {
        float eps = 0.012;
        float sx = smoothSpineSdf(p + vec2(eps, 0.0), halfLen, halfWidth, openDrive);
        float sy = smoothSpineSdf(p + vec2(0.0, eps), halfLen, halfWidth, openDrive);
        grad = normalize(vec2(sx - baseS, sy - baseS) + vec2(0.00001));
      }
      vec2 camShift = vec2(sin(time * 2.2), cos(time * 1.7)) * 0.008 * cameraIntensity * openDrive * edgeDamp;
      vec2 zoomUv = origin + (vUv - origin) * (1.0 - 0.05 * cameraIntensity * openDrive * edgeDamp) + camShift;
      vec2 refractUv = zoomUv - grad * boundaryField * 0.09 / vec2(aspect, 1.0);
      vec2 chromaStep = grad * boundaryField * 0.014 / vec2(aspect, 1.0);

      if (boundaryField > 0.01 && hasSource) {
        pageRgb.r = samplePage(refractUv + chromaStep).r;
        pageRgb.g = samplePage(refractUv).g;
        pageRgb.b = samplePage(refractUv - chromaStep).b;
      } else {
        pageRgb = samplePage(refractUv);
      }
    }

    vec3 tunnelRgb = insideMask > 0.002 ? sampleTunnel(p, openDrive) : vec3(0.0);

    // Multi-layer glowing rim along the irregular tear with dark scorched ionization corona
    vec3 rimGlow = vec3(0.0);
    float rimFade = stage == 2 ? (1.0 - smoothstep(0.86, 1.0, progress)) : smoothstep(0.0, 0.12, openDrive);
    float rimShade = 0.0;
    if (rimWide * rimFade > 0.004) {
      float rimTight = exp(-abs(sdf) / 0.0055);
      float rimFlicker = 0.72 + 0.28 * fxRidgeFbm(p * 22.0 + vec2(time * 3.1, -time * 2.2), seed + 19.0);
      vec3 rawRim = (rimColor * rimWide * 0.85 + rimCore * rimTight * 1.1) * rimFlicker * rimFade;
      rimGlow = rawRim / (vec3(1.0) + rawRim * 0.38);
      rimShade = clamp(rimWide * rimFade * 0.65, 0.0, 0.65);
    }

    vec3 darkenedEdge = mix(pageRgb, vec3(0.02, 0.024, 0.055), rimShade);
    vec3 baseRgb = mix(darkenedEdge, tunnelRgb, insideMask);

    gl_FragColor = vec4(baseRgb + rimGlow, 1.0);
    #include <colorspace_fragment>
  }
`;

export const riftSparkVertex = `
  in vec2 spawn;    // aspect-corrected local point on contour
  in vec2 velocity; // outward/tangential velocity
  in vec3 meta;     // phase, size, spin
  uniform float time;
  uniform float progress;
  uniform float aspect;
  uniform float scale;
  uniform float amplitude;
  uniform vec2 origin;
  out vec2 vLocal;
  out float vAlpha;
  out float vPhase;

  void main() {
    float localT = fract(time * 1.25 + meta.x);
    float lifeFade = sin(localT * FX_PI);
    vec2 drift = velocity * (localT * 0.36) + vec2(sin(localT * 9.0 + meta.x * 12.0), cos(localT * 7.0)) * 0.015;
    vec2 pos = spawn * scale + drift;

    vec2 dir = normalize(velocity + vec2(0.0001));
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 quad = dir * position.x * meta.y * 3.6 + perp * position.y * meta.y * 0.85;
    vec2 screenPos = origin + (pos + quad) / vec2(aspect, 1.0);

    vLocal = position.xy;
    vAlpha = amplitude * lifeFade;
    vPhase = meta.x;
    gl_Position = vec4(screenPos * 2.0 - 1.0, 0.0, 1.0);
  }
`;

export const riftSparkFragment = `${fragmentOutput}
  in vec2 vLocal;
  in float vAlpha;
  in float vPhase;
  uniform vec3 rimCore;
  uniform vec3 rimColor;

  void main() {
    float d2 = dot(vLocal * vec2(0.65, 1.35), vLocal * vec2(0.65, 1.35));
    float alpha = exp(-d2 * 4.0) * vAlpha;
    vec3 col = mix(rimColor, rimCore, 0.35 + 0.65 * vPhase);
    gl_FragColor = vec4(col * alpha * 1.35, alpha);
    #include <colorspace_fragment>
  }
`;
