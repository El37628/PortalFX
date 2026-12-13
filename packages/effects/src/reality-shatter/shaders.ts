import { fragmentOutput } from '@portalfx/renderer/shaders';

export const shatterVertexShader = `
  in float shardId;
  in vec4 shardMeta; // cx, cy, distFromOrigin, edgeFlag
  in float edgeProx;
  uniform sampler2D shardData; // 256x2 RGBA float texture
  uniform float aspect;
  out vec2 vUv;
  out vec3 vNormal;
  out float vEdgeFlag;
  out float vEdgeProx;
  out float vDist;
  out float vOpacity;

  vec3 rotateQuat(vec3 v, vec4 q) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
  }

  void main() {
    int id = clamp(int(shardId + 0.5), 0, 255);
    vec4 tAlpha = texelFetch(shardData, ivec2(id, 0), 0);
    vec4 quat = texelFetch(shardData, ivec2(id, 1), 0);

    vec3 rotatedPos = rotateQuat(position, quat);
    vec3 worldPos = vec3(shardMeta.xy, 0.0) + rotatedPos + tAlpha.xyz;

    // Perspective foreshortening centered at viewport midpoint, exact at z = 0
    vec2 ndcXY = vec2((worldPos.x / max(aspect, 0.001)) * 2.0 - 1.0, worldPos.y * 2.0 - 1.0);
    float focal = 2.4;
    float persp = focal / max(focal - worldPos.z, 0.4);

    vUv = uv;
    vNormal = normalize(rotateQuat(normal, quat));
    vEdgeFlag = shardMeta.w;
    vEdgeProx = edgeProx;
    vDist = shardMeta.z;
    vOpacity = tAlpha.w;
    gl_Position = vec4(ndcXY * persp, clamp(-worldPos.z * 0.25, -0.95, 0.95), 1.0);
  }
`;

export const shatterFragmentShader = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage; // 0: in-place, 1: arrival, 2: outgoing
  uniform float progress;
  uniform float glints;
  uniform float impact;
  in vec2 vUv;
  in vec3 vNormal;
  in float vEdgeFlag;
  in float vEdgeProx;
  in float vDist;
  in float vOpacity;

  void main() {
    if (vOpacity <= 0.002) discard;

    vec3 N = normalize(vNormal);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L1 = normalize(vec3(0.45, 0.65, 0.85));
    vec3 L2 = normalize(vec3(-0.6, -0.35, 0.72));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float ndv = abs(dot(N, V));
    float fresnel = pow(1.0 - ndv, 2.6);
    vec3 R = reflect(-V, N);
    float studioStrip = smoothstep(0.48, 0.92, abs(R.y + R.x * 0.38)) * (0.28 + 0.72 * fresnel);
    float spec = pow(max(dot(N, H1), 0.0), 46.0) * 1.45
               + pow(max(dot(N, H2), 0.0), 28.0) * 0.72
               + studioStrip * 0.62;

    // Active fracture timing for crack glow & impact flash
    float activeCurve = stage == 0
      ? pow(sin(3.14159265 * clamp(progress, 0.0, 1.0)), 1.0)
      : smoothstep(0.0, 0.9, progress);

    // Arrival uses opaque dark obsidian-jade shards that open outward along the timeline
    vec3 baseColor;
    if (stage == 1) {
      vec3 jadeBody = mix(vec3(0.012, 0.018, 0.028), vec3(0.09, 0.22, 0.25), fresnel * 0.72 + 0.08);
      baseColor = jadeBody;
    } else if (!gl_FrontFacing) {
      vec3 texColor = hasSource ? texture(source, vUv).rgb : vec3(0.025, 0.04, 0.055);
      baseColor = mix(texColor * 0.24, vec3(0.045, 0.095, 0.115), 0.55);
    } else {
      baseColor = hasSource ? texture(source, vUv).rgb : vec3(0.025, 0.04, 0.055);
    }

    // Crack propagation line along shard perimeter during early break (0-28% anticipation)
    float crackWave = smoothstep(0.01, 0.09, progress) * (1.0 - smoothstep(0.24, 0.5, progress));
    float crackReach = smoothstep(vDist - 0.18, vDist + 0.03, progress * 2.4);
    float crackLine = smoothstep(0.91, 0.995, vEdgeProx) * crackWave * crackReach;
    float crackStress = smoothstep(0.78, 0.95, vEdgeProx) * crackWave * crackReach * 0.28;

    // Impact highlight flash (18-32%) and arrival radial shockwave rim, strictly 0 at t = 0
    float arrivalEnv = smoothstep(0.0, 0.06, progress) * (1.0 - smoothstep(0.86, 1.0, progress));
    float shockwave = stage == 1
      ? exp(-pow((vDist - progress * 1.45) / 0.14, 2.0)) * arrivalEnv * 0.42
      : 0.0;
    float flash = stage == 1
      ? exp(-pow((progress - 0.1) / 0.12, 2.0)) * arrivalEnv * 0.34 + shockwave
      : exp(-pow((progress - 0.2) / 0.085, 2.0)) * 0.42 * impact * smoothstep(0.015, 0.1, progress);

    vec3 glassTint = vec3(0.48, 0.86, 0.8);
    vec3 prismAccent = mix(glassTint, vec3(0.72, 0.78, 1.0), clamp(fresnel * 1.2, 0.0, 1.0));
    vec3 glintColor = mix(prismAccent, vec3(1.0), 0.68);

    vec3 shaded;
    if (vEdgeFlag > 0.5) {
      // Smoked tempered-glass bevel edge with sharp prismatic Fresnel & studio-strip glint
      vec3 darkBevel = mix(vec3(0.03, 0.072, 0.088), vec3(0.16, 0.36, 0.38), fresnel * 0.85);
      shaded = darkBevel + prismAccent * (fresnel * 0.52) + glintColor * (spec * glints * 1.48);
    } else {
      float activeLight = stage == 1 ? arrivalEnv : smoothstep(0.02, 0.18, activeCurve);
      vec3 fresnelRim = prismAccent * fresnel * 0.52 * glints * (stage == 1 ? arrivalEnv * 1.05 : activeLight);
      vec3 specGlint = glintColor * spec * glints * (stage == 1 ? arrivalEnv * 0.94 : smoothstep(0.04, 0.22, activeCurve));
      vec3 crackGlow = mix(glassTint, vec3(0.96, 1.0, 0.98), 0.74) * (crackLine + crackStress) * (0.94 + 0.65 * impact);
      shaded = baseColor + fresnelRim + specGlint + crackGlow + glintColor * flash * (0.28 + 0.72 * vEdgeProx);
    }

    float finalAlpha = vOpacity;
    gl_FragColor = vec4(shaded, clamp(finalAlpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

export const shatterBackdropFragment = `${fragmentOutput}
  uniform float opacity;
  uniform vec2 origin;
  uniform float aspect;
  in vec2 vUv;

  void main() {
    if (opacity <= 0.002) discard;
    float d = length((vUv - origin) * vec2(aspect, 1.0));
    float aura = exp(-d * 3.1) * 0.42;
    vec3 col = mix(vec3(0.016, 0.03, 0.042), vec3(0.004, 0.007, 0.012), smoothstep(0.0, 1.05, d))
             + vec3(0.022, 0.052, 0.056) * aura;
    gl_FragColor = vec4(col, opacity);
    #include <colorspace_fragment>
  }
`;
