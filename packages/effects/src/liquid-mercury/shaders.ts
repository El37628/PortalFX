import { fragmentOutput, shaderMath } from '@portalfx/renderer/shaders';

export const liquidMercuryFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform float progress;
  uniform float aspect;
  uniform float time;
  uniform vec2 origin;
  uniform float direction;
  uniform float amplitude;
  uniform float frequency;
  uniform float metallic;
  uniform bool caustics;
  uniform vec3 colorBase;
  uniform vec3 colorHighlight;
  in vec2 vUv;
  ${shaderMath}

  vec3 samplePage(vec2 uv) {
    if (!hasSource) return vec3(0.018, 0.028, 0.046);
    return texture(source, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  }

  vec3 sampleStudioEnv(vec3 R) {
    // Analytical studio softbox strips & dark horizon for realistic liquid-metal reflections
    float overhead = smoothstep(0.32, 0.88, R.y) * smoothstep(0.68, 0.08, abs(R.x));
    float keyStrip = exp(-pow((R.y - 0.36) * 4.8, 2.0)) * smoothstep(0.85, 0.1, abs(R.x - 0.35 * direction));
    float rimStrip = exp(-pow((R.y + 0.24) * 5.2, 2.0)) * smoothstep(0.9, 0.15, abs(R.x + 0.48 * direction));
    float horizon = exp(-abs(R.y) * 9.0);
    vec3 sky = mix(colorBase * 0.24, colorHighlight * 1.08, clamp(overhead * 0.72 + keyStrip * 0.95 + horizon * 0.28, 0.0, 1.0));
    return sky + colorHighlight * (rimStrip * 0.65);
  }

  void main() {
    vec2 p = (vUv - origin) * vec2(aspect, 1.0);
    float r = length(p);
    float clamped = clamp(progress, 0.0, 1.0);
    float maxCorner = length(max(origin, vec2(1.0) - origin) * vec2(aspect, 1.0)) + 0.2;

    if (stage == 1) {
      if (clamped >= 0.999) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float t = smoothstep(0.0, 0.94, clamped);
      float frontR = mix(-0.10, maxCorner * 1.24, t);
      float ringDist = r - frontR;
      float feather = mix(0.04, 0.09, sin(clamped * FX_PI));
      float veilMask = smoothstep(-feather * 0.55, feather * 0.8, ringDist);
      float rimFade = smoothstep(0.0, 0.06, clamped) * (1.0 - smoothstep(0.86, 1.0, clamped));
      if (veilMask <= 0.001 && rimFade <= 0.001) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float envFactor = rimFade;
      float wave = sin(r * frequency * 1.9 - time * 10.5 * direction) * exp(-max(ringDist, 0.0) * 3.5);
      float dWave = cos(r * frequency * 1.9 - time * 10.5 * direction) * exp(-max(ringDist, 0.0) * 3.5);
      vec2 radial = r > 0.0005 ? p / r : vec2(0.0, 1.0);
      vec3 N = normalize(vec3(-radial * dWave * 0.24 * amplitude * envFactor, 1.0));
      vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
      vec3 studioEnv = sampleStudioEnv(R);
      float crest = pow(max(0.0, wave), 3.0) * exp(-abs(ringDist) * 5.0);
      float rimBand = exp(-abs(ringDist) / 0.03);
      vec3 metalColor = mix(colorBase * 0.35 + studioEnv * 0.45, colorHighlight, clamp(crest * 0.85 + rimBand * 0.4, 0.0, 1.0));
      vec3 spec = mix(metalColor, colorHighlight, 0.45) * (rimBand * 0.92 + crest * 0.75 * float(caustics));
      vec3 rgb = mix(colorBase * 0.22 + studioEnv * 0.35, metalColor * 0.65, rimBand) * veilMask + spec * rimFade;
      float alpha = clamp(max(veilMask, rimBand * rimFade * 0.95), 0.0, 1.0);
      gl_FragColor = vec4(rgb, alpha);
      #include <colorspace_fragment>
      return;
    }

    float activeCurve = stage == 0
      ? pow(sin(FX_PI * clamped), 1.15)
      : smoothstep(0.0, 0.9, clamped);

    if (activeCurve <= 0.0005 && (stage == 0 || clamped <= 0.0005)) {
      gl_FragColor = vec4(hasSource ? texture(source, vUv).rgb : vec3(0.018, 0.028, 0.046), 1.0);
      #include <colorspace_fragment>
      return;
    }

    float frontR = mix(0.05, maxCorner * 1.12, activeCurve);
    float envelope = smoothstep(-0.22, 0.08, frontR - r);
    float edgeMargin = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float edgeDamp = smoothstep(0.0, 0.1, edgeMargin);

    float phase = r * frequency * 2.2 - time * 11.0 * direction;
    float waveH = sin(phase) * exp(-r * 1.8) * envelope;
    float dWaveDr = cos(phase) * frequency * 2.2 * exp(-r * 1.8) * envelope;
    vec2 radial = r > 0.0005 ? p / r : vec2(0.0, 1.0);
    vec2 refrUv = vUv + radial * (dWaveDr * 0.0032 * amplitude * activeCurve * edgeDamp) / vec2(aspect, 1.0);

    vec3 pageRgb;
    if (hasSource) {
      vec2 chroma = radial * (0.0045 * amplitude * activeCurve * envelope) / vec2(aspect, 1.0);
      pageRgb.r = samplePage(refrUv + chroma).r;
      pageRgb.g = samplePage(refrUv).g;
      pageRgb.b = samplePage(refrUv - chroma).b;
    } else {
      pageRgb = samplePage(refrUv);
    }

    vec3 N = normalize(vec3(-radial * dWaveDr * 0.19 * amplitude * activeCurve, 1.0));
    vec3 L1 = normalize(vec3(0.45 * direction, 0.65, 0.85));
    vec3 L2 = normalize(vec3(-0.6 * direction, -0.35, 0.72));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    vec3 studioEnv = sampleStudioEnv(R);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.9);
    float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), 48.0) * 1.35
               + pow(max(dot(N, normalize(L2 + V)), 0.0), 26.0) * 0.7;
    float shockRim = exp(-abs(r - frontR) * 28.0) * activeCurve;
    float causticRibbon = caustics
      ? (pow(max(0.0, waveH), 2.0) * 0.8 + shockRim * 0.65) * amplitude
      : shockRim * 0.45 * amplitude;

    float mercuryMask = clamp(envelope * activeCurve * metallic * (0.38 + 0.62 * fresnel), 0.0, 0.94);
    vec3 chromeSurface = mix(studioEnv, colorHighlight, clamp(fresnel * 0.62 + causticRibbon * 0.72, 0.0, 1.0));
    vec3 composed = mix(pageRgb, chromeSurface, mercuryMask)
                  + colorHighlight * (spec * activeCurve * 0.92 + causticRibbon * 0.48 + studioEnv * fresnel * 0.28);

    if (stage == 2) {
      float cover = smoothstep(0.78, 1.0, clamped);
      vec3 finishMetal = mix(colorBase * 0.35, chromeSurface * 0.55, 0.5);
      composed = mix(composed, finishMetal, cover);
    }

    gl_FragColor = vec4(composed, 1.0);
    #include <colorspace_fragment>
  }
`;
