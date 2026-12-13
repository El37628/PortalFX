import { fragmentOutput, shaderMath } from '@portalfx/renderer/shaders';

export const emberBurnFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform float progress;
  uniform float aspect;
  uniform float seed;
  uniform float time;
  uniform vec2 origin;
  uniform float direction;
  uniform float spread;
  uniform float charWidth;
  uniform float heat;
  uniform vec3 colorCore;
  uniform vec3 colorFlame;
  uniform vec3 colorAsh;
  in vec2 vUv;
  ${shaderMath}

  vec3 samplePage(vec2 uv) {
    if (!hasSource) return vec3(0.018, 0.028, 0.046);
    return texture(source, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  }

  float burnField(vec2 p, float r, float frontR, float noiseScale) {
    if (abs(r - frontR) > 0.28) return r - frontR;
    vec2 rotated = fxRot(direction * 0.35) * p;
    float f = fxFbm(rotated * 5.5 + vec2(0.0, -time * 0.45), seed);
    float ridge = fxRidgeFbm(rotated * 11.0 - vec2(time * 0.3 * direction, time * 0.55), seed + 17.0);
    return (r - frontR) + ((f - 0.5) * 0.16 + (ridge - 0.35) * 0.09) * spread * noiseScale;
  }

  void main() {
    vec2 p = (vUv - origin) * vec2(aspect, 1.0);
    float r = length(p);
    float maxCorner = length(max(origin, vec2(1.0) - origin) * vec2(aspect, 1.0)) + 0.25;
    float clamped = clamp(progress, 0.0, 1.0);

    if (stage == 1) {
      if (clamped >= 0.999) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float t = smoothstep(0.0, 0.94, clamped);
      float frontR = mix(-0.10, maxCorner * 1.28, t);
      float sdf = burnField(p, r, frontR, smoothstep(0.0, 0.08, clamped));
      float feather = mix(0.032, 0.075, sin(clamped * FX_PI));
      float ashVeil = smoothstep(-feather * 0.5, feather * 0.85, sdf);
      float rimFade = smoothstep(0.0, 0.06, clamped) * (1.0 - smoothstep(0.86, 1.0, clamped));
      if (ashVeil <= 0.001 && rimFade <= 0.001) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float rimBand = exp(-abs(sdf) / max(charWidth * 0.32, 0.008));
      float hotCore = exp(-abs(sdf) / 0.01);
      float emberCrack = 0.0;
      if (ashVeil > 0.1 && sdf > 0.0 && sdf < 0.28) {
        vec2 warpP = fxRot(0.75) * p * 11.0;
        warpP += vec2(fxNoise(warpP * 0.7 + time * 0.15, seed + 23.0), fxNoise(warpP * 0.7 + vec2(4.2, 1.9), seed + 37.0)) * 2.1;
        float vein = 1.0 - abs(fxFbm(warpP, seed + 29.0) * 2.0 - 1.0);
        emberCrack = pow(vein, 4.5) * exp(-sdf * 8.0) * 0.45 * rimFade;
      }
      vec3 fireRim = (colorFlame * (rimBand * 1.1 + emberCrack) + colorCore * hotCore * 1.35) * heat;
      fireRim = fireRim / (vec3(1.0) + fireRim * 0.32);
      vec3 rgb = colorAsh * ashVeil + fireRim * rimFade;
      float alpha = clamp(max(ashVeil, rimBand * rimFade * 0.95), 0.0, 1.0);
      gl_FragColor = vec4(rgb, alpha);
      #include <colorspace_fragment>
      return;
    }

    float activeCurve = stage == 0
      ? pow(sin(FX_PI * clamped), 1.1)
      : smoothstep(0.0, 0.92, clamped);

    if (activeCurve <= 0.0005 && (stage == 0 || clamped <= 0.0005)) {
      gl_FragColor = vec4(hasSource ? texture(source, vUv).rgb : vec3(0.018, 0.028, 0.046), 1.0);
      #include <colorspace_fragment>
      return;
    }

    float frontR = stage == 0
      ? mix(0.0, maxCorner * 0.58, activeCurve)
      : mix(0.0, maxCorner * 1.18, activeCurve);
    float sdf = burnField(p, r, frontR, 1.0);

    // Subtle heat-haze distortion just outside the glowing burn rim
    float rimMask = exp(-abs(sdf) / max(charWidth * 0.42, 0.009));
    vec2 dir = r > 0.001 ? p / r : vec2(0.0, 1.0);
    vec2 heatShift = dir * (sin(r * 45.0 - time * 8.0) * 0.006 * rimMask * activeCurve) / vec2(aspect, 1.0);
    float singeShadow = 1.0 - exp(-max(sdf - charWidth * 0.1, 0.0) / max(charWidth * 0.8, 0.014)) * smoothstep(0.0, 0.026, sdf) * 0.24 * smoothstep(0.02, 0.18, activeCurve);
    vec3 pageRgb = samplePage(vUv + heatShift) * mix(1.0, 0.82, 1.0 - singeShadow);

    float scorched = 1.0 - smoothstep(0.0, charWidth, sdf);
    float burnedHole = 1.0 - smoothstep(-0.018, 0.018, sdf);
    float hotRim = exp(-abs(sdf) / 0.009);
    float emberCrack = 0.0;
    if (sdf < -0.014) {
      vec2 warpP = fxRot(0.75) * p * 11.0;
      warpP += vec2(fxNoise(warpP * 0.7 + time * 0.15, seed + 23.0), fxNoise(warpP * 0.7 + vec2(4.2, 1.9), seed + 37.0)) * 2.1;
      float vein = 1.0 - abs(fxFbm(warpP, seed + 29.0) * 2.0 - 1.0);
      emberCrack = pow(vein, 4.5) * exp(sdf * 6.5) * 0.52 * activeCurve;
    }
    vec3 charRgb = mix(pageRgb, colorAsh * 0.45, scorched * 0.84);
    vec3 insideVoid = mix(charRgb, colorAsh * 0.55, burnedHole) + colorFlame * emberCrack * heat;

    vec3 glow = (colorFlame * rimMask * 1.02 + colorCore * hotRim * 1.52) * heat * smoothstep(0.0, 0.08, activeCurve);
    if (stage == 2) glow *= (1.0 - smoothstep(0.88, 1.0, clamped));
    glow = glow / (vec3(1.0) + glow * 0.34);

    gl_FragColor = vec4(insideVoid + glow, 1.0);
    #include <colorspace_fragment>
  }
`;

export const emberParticleVertex = `
  in vec4 seedVec; // angle, radiusOffset, speed, size
  uniform float time;
  uniform float progress;
  uniform float aspect;
  uniform float frontR;
  uniform float direction;
  uniform float amplitude;
  uniform vec2 origin;
  out vec2 vLocal;
  out float vAlpha;
  out float vBokeh;

  void main() {
    float p = clamp(progress, 0.0, 1.0);
    float life = fract(time * 0.9 + seedVec.y);
    float theta = seedVec.x + direction * (time * 0.45 + life * 0.5);
    float bokeh = step(0.78, seedVec.z);
    float r = max(0.02, frontR + (life - 0.35) * (0.14 + 0.16 * bokeh));
    vec2 rimPos = vec2(cos(theta), sin(theta)) * r;
    vec2 drift = vec2(sin(life * 8.0 + seedVec.x) * 0.025 * direction, life * (0.11 + 0.09 * bokeh));
    float sizeScale = seedVec.w * mix(1.0, 3.2, bokeh);
    vec2 screenPos = origin + (rimPos + drift + position.xy * sizeScale) / vec2(aspect, 1.0);
    vLocal = position.xy;
    vAlpha = amplitude * sin(life * 3.14159265) * (1.0 - smoothstep(0.85, 1.0, p)) * mix(1.0, 0.36, bokeh);
    vBokeh = bokeh;
    gl_Position = vec4(screenPos * 2.0 - 1.0, 0.0, 1.0);
  }
`;

export const emberParticleFragment = `${fragmentOutput}
  in vec2 vLocal;
  in float vAlpha;
  in float vBokeh;
  uniform vec3 colorCore;
  uniform vec3 colorFlame;

  void main() {
    float d2 = dot(vLocal, vLocal);
    float falloff = mix(4.2, 1.85, vBokeh);
    float alpha = exp(-d2 * falloff) * vAlpha;
    vec3 col = mix(colorFlame, colorCore, exp(-d2 * mix(6.0, 2.2, vBokeh)));
    gl_FragColor = vec4(col * alpha * 1.4, alpha);
    #include <colorspace_fragment>
  }
`;
