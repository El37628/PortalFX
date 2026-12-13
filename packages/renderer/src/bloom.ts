import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { bloomMemoryBytes, ResourceScope, type Disposable } from '@portalfx/core';
import { fragmentOutput, vertexQuad } from './shaders';

/** Multi-scale Dual-Kawase bloom pyramid with anamorphic streaks, filmic highlight rolloff, and focal vignette. */
export class SelectiveBloom implements Disposable {
  private readonly scope: ResourceScope;
  private readonly target: WebGLRenderTarget;
  private readonly half: WebGLRenderTarget;
  private readonly quarter: WebGLRenderTarget;
  private readonly downHalfScene = new Scene();
  private readonly downQuarterScene = new Scene();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private closed = false;

  constructor(parent: ResourceScope, width: number, height: number, floatTargets = false) {
    this.scope = new ResourceScope(parent.limitBytes);
    const colorBpp = floatTargets ? 8 : 4;
    const totalBytes = bloomMemoryBytes(width, height, floatTargets);
    parent.own(this, totalBytes);

    const targetType = floatTargets ? HalfFloatType : UnsignedByteType;
    this.target = this.scope.own(
      new WebGLRenderTarget(width, height, {
        depthBuffer: true,
        stencilBuffer: false,
        type: targetType,
      }),
      width * height * (colorBpp + 4),
    );

    const halfW = Math.max(1, width >> 1);
    const halfH = Math.max(1, height >> 1);
    this.half = this.scope.own(
      new WebGLRenderTarget(halfW, halfH, {
        depthBuffer: false,
        stencilBuffer: false,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
        type: targetType,
      }),
      halfW * halfH * colorBpp,
    );

    const quarterW = Math.max(1, width >> 2);
    const quarterH = Math.max(1, height >> 2);
    this.quarter = this.scope.own(
      new WebGLRenderTarget(quarterW, quarterH, {
        depthBuffer: false,
        stencilBuffer: false,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
        type: targetType,
      }),
      quarterW * quarterH * colorBpp,
    );

    const geometry = this.scope.own(new BufferGeometry(), 360);
    geometry.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
        3,
      ),
    );
    geometry.setAttribute(
      'uv',
      new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), 2),
    );

    const threshold = floatTargets ? 0.96 : 0.84;
    const downHalfMat = this.scope.own(
      new ShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          image: { value: this.target.texture },
          stepUv: { value: new Vector2(1 / width, 1 / height) },
          threshold: { value: threshold },
        },
        vertexShader: vertexQuad,
        fragmentShader: `${fragmentOutput}
        uniform sampler2D image;
        uniform vec2 stepUv;
        uniform float threshold;
        in vec2 vUv;
        vec3 brightSample(vec2 uv) {
          vec4 s = texture(image, clamp(uv, vec2(0.0), vec2(1.0)));
          vec3 c = s.rgb * clamp(s.a, 0.0, 1.0);
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float soft = smoothstep(threshold - 0.14, threshold + 0.28, lum);
          float excess = max(lum - threshold * 0.78, 0.0) * soft;
          return c * (excess / max(lum, 0.0001));
        }
        void main() {
          vec2 d = stepUv * 1.65;
          vec3 acc = brightSample(vUv) * 0.36
                   + (brightSample(vUv + d) + brightSample(vUv - d)
                    + brightSample(vUv + vec2(d.x, -d.y)) + brightSample(vUv + vec2(-d.x, d.y))) * 0.16;
          gl_FragColor = vec4(acc, 1.0);
        }`,
      }),
    );
    this.downHalfScene.add(new Mesh(geometry, downHalfMat));

    const downQuarterMat = this.scope.own(
      new ShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          image: { value: this.half.texture },
          stepUv: { value: new Vector2(1 / halfW, 1 / halfH) },
        },
        vertexShader: vertexQuad,
        fragmentShader: `${fragmentOutput}
        uniform sampler2D image;
        uniform vec2 stepUv;
        in vec2 vUv;
        vec3 tap(vec2 uv) {
          return texture(image, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
        }
        void main() {
          vec2 d = stepUv * 2.1;
          vec3 kawase = tap(vUv) * 0.34
                      + (tap(vUv + d) + tap(vUv - d)
                       + tap(vUv + vec2(d.x, -d.y)) + tap(vUv + vec2(-d.x, d.y))) * 0.165;
          // Subtle horizontal anamorphic lens streak on intense optical peaks
          vec2 ax1 = vec2(stepUv.x * 4.5, 0.0);
          vec2 ax2 = vec2(stepUv.x * 9.0, 0.0);
          vec3 s1 = max(tap(vUv + ax1) + tap(vUv - ax1) - vec3(0.45), vec3(0.0));
          vec3 s2 = max(tap(vUv + ax2) + tap(vUv - ax2) - vec3(0.55), vec3(0.0));
          gl_FragColor = vec4(kawase + (s1 * 0.16 + s2 * 0.09), 1.0);
        }`,
      }),
    );
    this.downQuarterScene.add(new Mesh(geometry, downQuarterMat));

    this.material = this.scope.own(
      new ShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: false,
        uniforms: {
          image: { value: this.target.texture },
          halfBloom: { value: this.half.texture },
          quarterBloom: { value: this.quarter.texture },
          gain: { value: 0 },
          origin: { value: new Vector2(0.5, 0.5) },
          time: { value: 0 },
        },
        vertexShader: vertexQuad,
        fragmentShader: `${fragmentOutput}
        uniform sampler2D image;
        uniform sampler2D halfBloom;
        uniform sampler2D quarterBloom;
        uniform float gain;
        uniform vec2 origin;
        uniform float time;
        in vec2 vUv;
        float hashGrain(vec2 p, float t) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031 + t * 0.017);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z) - 0.5;
        }
        vec3 filmicShoulder(vec3 c) {
          // Leave standard [0..1] UI colors untouched; apply AgX-style highlight rolloff above 1.0.
          vec3 base = min(c, vec3(1.0));
          vec3 over = max(c - vec3(1.0), vec3(0.0));
          vec3 compressed = over / (vec3(1.0) + over * 0.85);
          vec3 raw = base + compressed * 0.16;
          float lum = dot(raw, vec3(0.2126, 0.7152, 0.0722));
          float peakOver = max(over.r, max(over.g, over.b));
          float desat = smoothstep(0.12, 2.2, peakOver) * 0.48;
          return clamp(mix(raw, vec3(lum), desat), vec3(0.0), vec3(1.0));
        }
        void main() {
          vec4 c = texture(image, vUv);
          if (gain <= 0.0005) {
            gl_FragColor = c;
            #include <colorspace_fragment>
            return;
          }
          vec3 bHalf = texture(halfBloom, clamp(vUv, vec2(0.001), vec2(0.999))).rgb;
          vec3 bQuarter = texture(quarterBloom, clamp(vUv, vec2(0.001), vec2(0.999))).rgb;
          vec3 halo = bHalf * 0.62 + bQuarter * 0.92;

          float baseAlpha = clamp(c.a, 0.0, 1.0);
          float haloAlpha = clamp(dot(halo, vec3(0.3333)) * gain * 0.42, 0.0, 1.0);
          float outAlpha = clamp(baseAlpha + haloAlpha * (1.0 - baseAlpha), 0.0, 1.0);
          if (outAlpha <= 0.001) {
            gl_FragColor = vec4(0.0);
            #include <colorspace_fragment>
            return;
          }

          // Un-premultiply before vignette/dither so revealed transparent regions stay 100% clear.
          vec3 straightBase = baseAlpha > 0.001 ? c.rgb / baseAlpha : vec3(0.0);
          float vigDist = length(vUv - origin);
          float vignette = 1.0 - smoothstep(0.35, 1.18, vigDist) * 0.14 * gain;
          float shadowMask = 1.0 - smoothstep(0.04, 0.42, dot(straightBase, vec3(0.3333)));
          float dither = hashGrain(vUv * 640.0, time) * 0.008 * gain * shadowMask * baseAlpha;

          vec3 premulHdr = max(straightBase * vignette + vec3(dither), vec3(0.0)) * baseAlpha + halo * gain * 1.18;
          vec3 rgb = filmicShoulder(premulHdr);
          gl_FragColor = vec4(rgb, outAlpha);
          #include <colorspace_fragment>
        }`,
      }),
    );
    this.scene.add(new Mesh(geometry, this.material));
  }

  get bytes(): number {
    return this.scope.stats().bytes;
  }

  /** Prepare the linear scene variant and all Dual-Kawase passes before playback. */
  async prepare(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: OrthographicCamera,
    check: () => void,
  ): Promise<number> {
    let submitMs = 0;
    const compile = async (targetScene: Scene, targetCamera: OrthographicCamera) => {
      check();
      const start = performance.now();
      const ready = renderer.compileAsync(targetScene, targetCamera);
      submitMs += performance.now() - start;
      await ready;
      check();
    };
    try {
      check();
      renderer.initRenderTarget(this.target);
      renderer.initRenderTarget(this.half);
      renderer.initRenderTarget(this.quarter);

      renderer.setRenderTarget(this.target);
      await compile(scene, camera);

      renderer.setRenderTarget(this.half);
      await compile(this.downHalfScene, this.camera);

      renderer.setRenderTarget(this.quarter);
      await compile(this.downQuarterScene, this.camera);
    } finally {
      renderer.setRenderTarget(null);
    }
    await compile(this.scene, this.camera);
    return submitMs;
  }

  render(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: OrthographicCamera,
    gain: number,
    origin: readonly [number, number] = [0.5, 0.5],
    time = 0,
  ): void {
    if (this.closed) return;
    this.material.uniforms['gain']!.value = Math.max(0, Math.min(1, gain));
    (this.material.uniforms['origin']!.value as Vector2).set(origin[0], origin[1]);
    this.material.uniforms['time']!.value = time;

    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);

    renderer.setRenderTarget(this.half);
    renderer.render(this.downHalfScene, this.camera);

    renderer.setRenderTarget(this.quarter);
    renderer.render(this.downQuarterScene, this.camera);

    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.downHalfScene.clear();
    this.downQuarterScene.clear();
    this.scene.clear();
    this.scope.dispose();
  }
}
