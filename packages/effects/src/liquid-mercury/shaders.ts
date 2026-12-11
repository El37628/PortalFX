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

  void main() {
    vec2 p = (vUv - origin) * vec2(aspect, 1.0);
    float r = length(p);
    float clamped = clamp(progress, 0.0, 1.0);
    float maxCorner = length(max(origin, vec2(1.0) - origin) * vec2(aspect, 1.0)) + 0.2;

    if (stage == 1) {
      float fadeOut = 1.0 - smoothstep(0.82, 1.0, clamped);
      if (fadeOut <= 0.002) {
        gl_FragColor = vec4(0.0);
        #include <colorspace_fragment>
        return;
      }
      float openEase = 1.0 - pow(1.0 - smoothstep(0.0, 0.92, clamped), 2.1);
      float frontR = mix(0.01, maxCorner * 1.15, openEase);
      float ringDist = r - frontR;
      float veilMask = smoothstep(-0.045, 0.05, ringDist);
      float wave = sin(r * frequency * 1.9 - time * 10.5 * direction) * exp(-abs(ringDist) * 8.5);
      float crest = pow(max(0.0, wave), 3.0);
      float rimBand = exp(-abs(ringDist) / 0.03);
      vec3 metalColor = mix(colorBase, colorHighlight, clamp(crest * 0.9 + rimBand * 0.45, 0.0, 1.0));
      vec3 spec = metalColor * (rimBand * 0.92 + crest * 0.75 * float(caustics));
      vec3 rgb = mix(colorBase * 0.25, metalColor * 0.65, rimBand) * veilMask + spec * fadeOut;
      float alpha = clamp(max(veilMask * fadeOut * 0.92, rimBand * fadeOut * 0.94), 0.0, 1.0);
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

    vec3 N = normalize(vec3(-radial * dWaveDr * 0.16 * amplitude * activeCurve, 1.0));
    vec3 L1 = normalize(vec3(0.45 * direction, 0.65, 0.85));
    vec3 L2 = normalize(vec3(-0.6 * direction, -0.35, 0.72));
    vec3 V = vec3(0.0, 0.0, 1.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), 36.0) * 1.25
               + pow(max(dot(N, normalize(L2 + V)), 0.0), 22.0) * 0.65;
    float causticRibbon = caustics ? pow(max(0.0, waveH), 2.0) * 0.75 * amplitude : 0.0;

    float mercuryMask = clamp(envelope * activeCurve * metallic * (0.35 + 0.65 * fresnel), 0.0, 0.92);
    vec3 chromeSurface = mix(colorBase, colorHighlight, clamp(fresnel * 0.8 + causticRibbon, 0.0, 1.0));
    vec3 composed = mix(pageRgb, chromeSurface, mercuryMask) + colorHighlight * (spec * activeCurve * 0.85 + causticRibbon * 0.45);

    if (stage == 2) {
      float cover = smoothstep(0.78, 1.0, clamped);
      vec3 finishMetal = mix(colorBase * 0.35, chromeSurface * 0.55, 0.5);
      composed = mix(composed, finishMetal, cover);
    }

    gl_FragColor = vec4(composed, 1.0);
    #include <colorspace_fragment>
  }
`;
