import { fragmentOutput, shaderMath } from '@portalfx/renderer/shaders';

export const cyberGlitchFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform float progress;
  uniform float aspect;
  uniform float seed;
  uniform float time;
  uniform vec2 origin;
  uniform float direction;
  uniform float intensity;
  uniform float sliceDensity;
  uniform float chromaShift;
  uniform float scanlines;
  uniform vec3 colorPrimary;
  uniform vec3 colorSecondary;
  in vec2 vUv;
  ${shaderMath}

  vec3 samplePage(vec2 uv) {
    if (!hasSource) return vec3(0.018, 0.028, 0.046);
    return texture(source, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  }

  void main() {
    float p = clamp(progress, 0.0, 1.0);
    if (stage == 1) {
      // Arrival: 100% opaque scanline curtain sweeps open per row to reveal the live destination.
      if (p >= 0.999) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float t = smoothstep(0.0, 0.92, p);
      float rowId = floor(vUv.y * sliceDensity);
      float rowRand = fxHash(vec2(rowId, floor(time * 22.0)), seed * 0.01);
      float rowLag = fxHash(vec2(rowId, seed * 0.13), seed) * 0.34;
      float bandT = clamp((t - rowLag * 0.45) / max(1.0 - rowLag * 0.45, 0.01), 0.0, 1.0);
      float bandProgress = mix(-0.08, 1.14, bandT);
      float rimFade = smoothstep(0.0, 0.06, p) * (1.0 - smoothstep(0.86, 1.0, p));
      float sweepX = direction > 0.0 ? vUv.x : (1.0 - vUv.x);
      float frontDist = sweepX - bandProgress;
      float veilMask = smoothstep(-0.045, 0.055, frontDist);
      if (veilMask <= 0.001 && rimFade <= 0.001) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float lockEdge = exp(-abs(frontDist) / 0.022) * (1.0 - p * 0.45);
      float scan = 1.0 - scanlines * 0.28 * (0.5 + 0.5 * sin(vUv.y * 260.0));
      float noiseBar = step(0.84, rowRand) * lockEdge;
      vec3 sweepGlow = (colorPrimary * lockEdge * 1.15 + colorSecondary * noiseBar * 0.9) * intensity;
      sweepGlow = sweepGlow / (vec3(1.0) + sweepGlow * 0.32);
      vec3 darkBg = vec3(0.012, 0.018, 0.032) * scan;
      vec3 rgb = darkBg * veilMask + sweepGlow * rimFade;
      float alpha = clamp(max(veilMask, lockEdge * rimFade * 0.95), 0.0, 1.0);
      gl_FragColor = vec4(rgb, alpha);
      #include <colorspace_fragment>
      return;
    }

    float activeCurve = stage == 0
      ? pow(sin(FX_PI * p), 1.15)
      : smoothstep(0.0, 0.88, p);

    if (activeCurve <= 0.0005 && (stage == 0 || p <= 0.0005)) {
      gl_FragColor = vec4(hasSource ? texture(source, vUv).rgb : vec3(0.018, 0.028, 0.046), 1.0);
      #include <colorspace_fragment>
      return;
    }

    float coverPhase = stage == 2 ? smoothstep(0.76, 1.0, p) : 0.0;
    float timeBucket = floor(time * 24.0 + p * 8.0);
    float bandIdx = floor(vUv.y * sliceDensity);
    float fineIdx = floor(vUv.y * (sliceDensity * 2.5));
    float h1 = fxHash(vec2(bandIdx, timeBucket), seed * 0.013);
    float h2 = fxHash(vec2(fineIdx, timeBucket * 1.3), seed * 0.031);
    float blockHash = fxHash(floor(vUv * vec2(10.0, 8.0)), floor(time * 16.0) + seed * 0.07);

    // Proximity to click/action origin boosts the focal tear around origin.y
    float dyOrigin = abs(vUv.y - origin.y);
    float originFocus = 1.0 + exp(-dyOrigin * 6.5) * 0.65;
    float shearMask = step(0.62 - 0.18 * activeCurve, h1);
    float jitterMask = step(0.76, h2);
    float blockMask = step(0.84 - 0.14 * activeCurve, blockHash) * activeCurve;
    float dirShift = ((h1 - 0.5) * 2.0 + direction * 0.35) * shearMask * 0.075 * intensity * activeCurve * originFocus;
    float microShift = ((h2 - 0.5) * jitterMask * 0.022 + (blockHash - 0.5) * blockMask * 0.05) * intensity * activeCurve;

    vec2 sampleUv = vUv + vec2(dirShift + microShift, (h2 - 0.5) * blockMask * 0.015 * intensity);
    vec2 distFromOrigin = (vUv - origin) * vec2(aspect, 1.0);
    float chromaRad = 0.004 + 0.014 * chromaShift * intensity * activeCurve * (0.55 + 0.65 * shearMask);
    vec2 splitOffset = vec2(chromaRad * direction, 0.002 * chromaShift * (h2 - 0.5));

    vec3 pageRgb;
    if (hasSource) {
      pageRgb.r = samplePage(sampleUv + splitOffset).r;
      pageRgb.g = samplePage(sampleUv).g;
      pageRgb.b = samplePage(sampleUv - splitOffset).b;
    } else {
      vec3 baseTone = vec3(0.018, 0.028, 0.046);
      pageRgb = baseTone + colorPrimary * shearMask * 0.24 * activeCurve + colorSecondary * jitterMask * 0.2 * activeCurve;
    }

    // Phosphor scanlines, aperture grille subpixel sheen, and edge signal arc around shear boundaries
    float edgeLine = abs(fract(vUv.y * sliceDensity) - 0.5);
    float sliceSpark = smoothstep(0.42, 0.5, edgeLine) * shearMask * activeCurve;
    float scanMod = (1.0 - scanlines * 0.22 * activeCurve * (0.5 + 0.5 * sin(vUv.y * 280.0 + time * 14.0)))
                  * (1.0 - scanlines * 0.08 * activeCurve * (0.5 + 0.5 * sin(vUv.x * 420.0)));
    float originPulse = exp(-length(distFromOrigin) * 3.8) * activeCurve * 0.32;

    vec3 neonAccent = colorPrimary * (sliceSpark * 0.88 + originPulse * 0.7)
                    + colorSecondary * (jitterMask * shearMask * 0.65 * activeCurve);
    neonAccent = neonAccent / (vec3(1.0) + neonAccent * 0.35);

    vec3 composed = pageRgb * scanMod + neonAccent;
    if (stage == 2) {
      vec3 endSlate = vec3(0.012, 0.018, 0.032) * scanMod + neonAccent * (0.28 * (1.0 - smoothstep(0.9, 1.0, p)));
      composed = mix(composed, endSlate, coverPhase);
    }

    gl_FragColor = vec4(composed, 1.0);
    #include <colorspace_fragment>
  }
`;
