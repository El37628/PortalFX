import { fragmentOutput, shaderMath } from '@portalfx/renderer/shaders';

export const blackHoleFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform float progress;
  uniform float aspect;
  uniform float seed;
  uniform float time;
  uniform vec2 origin;
  uniform float baseRadius;
  uniform float distortion;
  uniform float swirl;
  uniform vec3 colorCore;
  uniform vec3 colorMid;
  uniform vec3 colorEdge;
  in vec2 vUv;
  ${shaderMath}

  vec3 samplePage(vec2 uv) {
    if (!hasSource) return vec3(0.018, 0.028, 0.046);
    return texture(source, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  }

  void main() {
    vec2 p = (vUv - origin) * vec2(aspect, 1.0);
    float r = length(p);
    float maxCorner = length(max(origin, vec2(1.0) - origin) * vec2(aspect, 1.0)) + 0.15;

    if (stage == 1) {
      // Arrival: 100% opaque singularity veil opens along the timeline with a feathered Doppler photon ring.
      float clamped = clamp(progress, 0.0, 1.0);
      float t = smoothstep(0.0, 0.94, clamped);
      float openRadius = mix(-0.08, maxCorner * 1.18, t);
      float rimWidth = mix(0.036, 0.092, sin(clamped * FX_PI));
      float noiseScale = smoothstep(0.0, 0.08, clamped);
      float noiseJit = abs(r - openRadius) < 0.22
        ? (fxFbm(p * 11.5 + vec2(time * 0.55, -time * 0.38), seed) - 0.5) * 0.036 * (1.0 - clamped * 0.45) * noiseScale
        : 0.0;
      float distFromRim = r + noiseJit - openRadius;
      float feather = mix(0.045, 0.11, sin(clamped * FX_PI));
      float veilMask = smoothstep(-feather * 0.55, feather * 0.85, distFromRim);
      float rimBand = exp(-abs(distFromRim) / max(rimWidth * 0.27, 0.006));
      float outerCorona = exp(-max(distFromRim, 0.0) / max(rimWidth * 0.52, 0.012)) * smoothstep(-0.04, 0.02, distFromRim);
      float innerSpark = exp(-abs(distFromRim - 0.007) / 0.0075);
      float theta = atan(p.y, p.x);
      vec2 radialDir = vec2(cos(theta), sin(theta));
      vec2 streakCoord = fxRot(swirl * 1.15 * (1.0 - clamped) + time * 1.25) * radialDir * (2.3 + r * 3.1);
      float streak = (rimBand + outerCorona > 0.01)
        ? 0.58 + 0.42 * fxRidgeFbm(streakCoord + vec2(r * 5.2 - time * 1.65), seed + 7.0)
        : 0.58;
      float dopplerArc = pow(0.5 + 0.5 * cos(theta + 0.65 - clamped * 0.9), 1.35);
      float rimFade = smoothstep(0.0, 0.08, clamped) * (1.0 - smoothstep(0.86, 1.0, clamped));

      if (veilMask <= 0.001 && rimFade <= 0.001) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }

      vec3 veilColor = vec3(0.008, 0.012, 0.022);
      vec3 warmRim = mix(colorMid, colorCore, clamp(rimBand * 0.88, 0.0, 1.0)) * (rimBand * 0.96 + outerCorona * 0.34) * streak * mix(0.75, 1.18, dopplerArc);
      vec3 blueRim = colorEdge * (innerSpark * 0.85 + rimBand * 0.16 * (1.0 - dopplerArc));
      vec3 rimColor = (warmRim + blueRim) / (vec3(1.0) + (warmRim + blueRim) * 0.32);
      vec3 finalRgb = veilColor * veilMask + rimColor * rimFade;
      float finalAlpha = clamp(max(veilMask, max(rimBand, outerCorona * 0.55) * rimFade * 0.92), 0.0, 1.0);
      gl_FragColor = vec4(finalRgb, finalAlpha);
      #include <colorspace_fragment>
      return;
    }

    // Exact source frame at t = 0 (and t = 1 for in-place)
    float activeCurve = stage == 0
      ? pow(sin(FX_PI * clamp(progress, 0.0, 1.0)), 1.25)
      : smoothstep(0.0, 0.85, progress);

    if (activeCurve <= 0.0005 && (stage == 0 || progress <= 0.0005)) {
      gl_FragColor = vec4(hasSource ? texture(source, vUv).rgb : vec3(0.018, 0.028, 0.046), 1.0);
      #include <colorspace_fragment>
      return;
    }

    // Stage timing:
    // 0-15%: subtle warp, 15-60%: tangential/radial lensing & disk,
    // 60-85%: contraction into event horizon & peak disk, 85-100%: cosmic cover.
    float warpDrive = stage == 0
      ? activeCurve
      : smoothstep(0.0, 0.78, progress);
    float collapsePhase = stage == 2 ? smoothstep(0.55, 0.92, progress) : 0.0;
    float coverPhase = stage == 2 ? smoothstep(0.82, 1.0, progress) : 0.0;

    float horizonR = baseRadius * (stage == 0 ? 0.68 * activeCurve : mix(0.08, 1.05, warpDrive) + collapsePhase * maxCorner * 1.05);
    float softR = sqrt(r * r + 0.0014);

    // Gravitational deflection + angular frame-dragging (softly tapered at screen edges to avoid clamp smear)
    float edgeMargin = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float edgeDamp = smoothstep(0.0, 0.14, edgeMargin);
    float einsteinR = max(horizonR * 1.38, baseRadius * 0.65 * warpDrive);
    float pull = (einsteinR * einsteinR) / (softR * softR + einsteinR * 0.36);
    float radialFactor = clamp(pull * (0.28 + 0.68 * distortion) * warpDrive * edgeDamp, 0.0, 0.9);
    float twistAngle = swirl * warpDrive * edgeDamp * (0.45 + 0.75 * distortion) * exp(-r * 1.9) / (softR + 0.11);

    vec2 bentP = fxRot(twistAngle) * (p * (1.0 - radialFactor) * (1.0 - 0.032 * warpDrive * edgeDamp));
    vec2 warpedUv = origin + bentP / vec2(aspect, 1.0);

    // Subtle chromatic lensing offset near high-curvature Einstein ring
    float ringFocus = exp(-abs(r - horizonR * 1.28) * 14.0) * warpDrive * distortion;
    vec2 chromaDelta = (bentP / max(length(bentP), 0.001)) * 0.0075 * ringFocus / vec2(aspect, 1.0);
    vec3 pageColor;
    if (ringFocus > 0.01 && hasSource) {
      pageColor.r = samplePage(warpedUv + chromaDelta).r;
      pageColor.g = samplePage(warpedUv).g;
      pageColor.b = samplePage(warpedUv - chromaDelta).b;
    } else {
      pageColor = samplePage(warpedUv);
    }

    // Event horizon shadow & smooth gravitational darkening around the well
    float horizonMask = smoothstep(horizonR * 0.88, horizonR * 1.2, r);
    float lensingDim = mix(0.32, 1.0, smoothstep(horizonR * 1.02, horizonR * 2.5, r));
    vec3 baseScene = mix(vec3(0.008, 0.011, 0.018), pageColor * lensingDim, horizonMask);

    // 3D-tilted accretion disk + gravitationally bent secondary halo arc
    float tilt = -0.34 + (fract(seed * 0.0137) - 0.5) * 0.24;
    vec2 diskP = fxRot(tilt) * p;
    vec2 foreshortened = vec2(diskP.x, diskP.y * 2.95);
    float dR = length(foreshortened);
    float diskScale = max(horizonR * 1.08, baseRadius * 0.92 * warpDrive);
    float diskOuter = diskScale * 2.35;
    float diskPresence = warpDrive * (1.0 - smoothstep(0.86, 1.0, coverPhase));

    vec3 diskLight = vec3(0.0);
    float diskOcclusion = 0.0;
    if (diskPresence > 0.002 && (dR < diskOuter * 1.08 || r < horizonR * 3.8)) {
      float dAngle = atan(foreshortened.y, foreshortened.x);
      float radialBand = smoothstep(diskScale * 0.62, diskScale * 1.02, dR)
                       * (1.0 - smoothstep(diskScale * 1.18, diskOuter, dR));
      float frontHalf = smoothstep(0.035, -0.035, diskP.y);
      float rearOcclusion = mix(horizonMask, 1.0, frontHalf);

      float diskIntensity = 0.0;
      float dustLanes = 1.0;
      if (radialBand * rearOcclusion > 0.002) {
        float spiralPhase = dAngle + 5.2 / (dR + 0.065) - time * (2.6 + swirl * 0.9);
        float plasma = fxFbm(vec2(dR * 16.0 - time * 1.2, spiralPhase * 1.35), seed);
        float filaments = fxRidgeFbm(vec2(dR * 28.0, spiralPhase * 2.2), seed + 31.0);
        dustLanes = 0.46 + 0.54 * smoothstep(0.22, 0.78, plasma);
        float doppler = mix(0.48, 1.42, pow(0.5 + 0.5 * cos(dAngle + 0.55), 1.45));
        float iscoCore = exp(-abs(dR - diskScale * 0.95) / max(0.024 * warpDrive, 0.008)) * 0.48;
        diskIntensity = (radialBand * (0.3 + 0.52 * plasma + 0.6 * filaments) + iscoCore) * doppler * rearOcclusion * dustLanes;
        diskOcclusion = max(diskOcclusion, clamp(radialBand * rearOcclusion * 0.86, 0.0, 0.86));
      }

      // Secondary bent upper/lower gravitational halo (far-side disk light curved over/under shadow)
      float haloRadius = max(horizonR * 1.14, diskScale * 1.04);
      float haloCurve = exp(-abs(r - haloRadius) / max(0.026 * (0.6 + warpDrive), 0.009));
      float polarBias = smoothstep(0.18, 0.86, abs(diskP.y) / max(r, 0.001));
      float haloIntensity = 0.0;
      if (haloCurve * polarBias > 0.004) {
        float haloNoise = 0.55 + 0.45 * fxFbm(vec2(atan(p.y, p.x) * 3.0 + time * 1.6, r * 14.0), seed + 53.0);
        haloIntensity = haloCurve * polarBias * haloNoise * smoothstep(horizonR * 0.84, horizonR * 1.06, r);
        diskOcclusion = max(diskOcclusion, clamp(haloIntensity * 0.65, 0.0, 0.72));
      }

      // Crisp blue-white photon ring + inner Einstein crescent edge highlight
      float photonRing = exp(-abs(r - horizonR * 1.02) / max(0.009 * (0.5 + warpDrive), 0.0045));
      float innerCrescent = exp(-abs(r - horizonR * 0.96) / max(0.006 * (0.5 + warpDrive), 0.0035)) * (0.55 + 0.45 * sin(atan(p.y, p.x) * 2.0 + time * 1.4));
      if (photonRing > 0.005) {
        photonRing *= 0.72 + 0.28 * fxNoise(p * 20.0 + time * 2.0, seed);
        diskOcclusion = max(diskOcclusion, clamp(photonRing * 0.72, 0.0, 0.76));
      }

      vec3 rawPlasma = mix(colorMid * 0.82, colorCore, clamp(diskIntensity * 0.6, 0.0, 1.0)) * diskIntensity * 0.82
                     + mix(colorMid * 0.85, colorCore, 0.35) * haloIntensity * 0.58
                     + colorEdge * (photonRing * 0.82 + innerCrescent * 0.42);

      // Confined warm/blue relativistic streaks close to the gravity well
      float streakMask = smoothstep(horizonR * 1.0, horizonR * 1.85, r) * (1.0 - smoothstep(horizonR * 1.85, horizonR * 2.8, r));
      if (streakMask > 0.005) {
        float streakTheta = atan(p.y, p.x);
        float lightStreaks = fxRidgeFbm(vec2(streakTheta * 6.0, log(softR + 0.05) * 4.5 + time * 2.2), seed + 91.0);
        rawPlasma += mix(colorMid, colorEdge, 0.55) * pow(lightStreaks, 2.4) * streakMask * warpDrive * 0.32;
      }

      // Soft highlight rolloff prevents solid white saturation on light webpages
      diskLight = rawPlasma / (vec3(1.0) + rawPlasma * 0.42);
    }

    vec3 deepPocket = vec3(0.012, 0.016, 0.028);
    vec3 shadowedScene = mix(baseScene, deepPocket, diskOcclusion * diskPresence);
    vec3 composed = shadowedScene + diskLight * diskPresence;

    if (stage == 2) {
      vec3 endVoid = vec3(0.01, 0.013, 0.022) + diskLight * 0.12 * (1.0 - smoothstep(0.9, 1.0, progress));
      composed = mix(composed, endVoid, coverPhase);
    }

    gl_FragColor = vec4(composed, 1.0);
    #include <colorspace_fragment>
  }
`;

export const blackHoleParticleVertex = `
  in vec4 orbit; // radius, angle, speed, inclination
  in vec3 meta;  // size, temperature, phase
  uniform float time;
  uniform float progress;
  uniform float swirl;
  uniform float aspect;
  uniform vec2 origin;
  uniform float tilt;
  uniform float horizonR;
  uniform float amplitude;
  out vec2 vLocal;
  out float vTemp;
  out float vAlpha;

  void main() {
    float p = clamp(progress, 0.0, 1.0);
    float theta = orbit.y + orbit.z * (time * (1.0 + swirl * 0.65) + meta.z * 0.4);
    float shrink = mix(1.0, 0.24, p);
    float r = max(horizonR * 0.95, orbit.x * shrink);
    vec2 flatPos = vec2(cos(theta) * r, sin(theta) * r * (0.34 + orbit.w * 0.12));

    float c = cos(tilt), s = sin(tilt);
    mat2 rot = mat2(c, -s, s, c);
    vec2 tilted = rot * flatPos;

    // Tangent direction for curved motion-streak alignment
    vec2 rawTangent = vec2(-sin(theta), cos(theta) * (0.34 + orbit.w * 0.12));
    vec2 tangent = normalize(rot * rawTangent + vec2(0.0001));
    vec2 normal = vec2(-tangent.y, tangent.x);

    float stretch = mix(2.2, 5.5, clamp(swirl * 0.5 + p * 0.5, 0.0, 1.0));
    vec2 quadOffset = tangent * position.x * meta.x * stretch + normal * position.y * meta.x;
    vec2 screenPos = origin + (tilted + quadOffset) / vec2(aspect, 1.0);

    vLocal = position.xy;
    vTemp = meta.y;
    vAlpha = amplitude * (0.35 + 0.65 * sin(meta.z * 6.2831 + time * 4.0) * 0.5 + 0.5);
    gl_Position = vec4(screenPos * 2.0 - 1.0, 0.0, 1.0);
  }
`;

export const blackHoleParticleFragment = `${fragmentOutput}
  in vec2 vLocal;
  in float vTemp;
  in float vAlpha;
  uniform vec3 colorCore;
  uniform vec3 colorMid;
  uniform vec3 colorEdge;

  void main() {
    float d2 = dot(vLocal * vec2(0.7, 1.4), vLocal * vec2(0.7, 1.4));
    float alpha = exp(-d2 * 3.8) * vAlpha;
    vec3 col = vTemp > 0.72 ? colorEdge : mix(colorMid, colorCore, vTemp);
    gl_FragColor = vec4(col * alpha * 1.25, alpha);
    #include <colorspace_fragment>
  }
`;
