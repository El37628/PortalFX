import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { ResourceScope, type Disposable } from '@portalfx/core';
import { fragmentOutput, vertexQuad } from './shaders';

/** One bounded target and one output pass. Alpha is preserved; no temporal state. */
export class SelectiveBloom implements Disposable {
  private readonly scope: ResourceScope;
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private closed = false;
  constructor(parent: ResourceScope, width: number, height: number, floatTargets = false) {
    this.scope = new ResourceScope(parent.limitBytes);
    const bytesPerPixel = (floatTargets ? 8 : 4) + 4; // Color + depth attachment.
    parent.own(this, width * height * bytesPerPixel + 120);
    this.target = this.scope.own(
      new WebGLRenderTarget(width, height, {
        depthBuffer: true,
        stencilBuffer: false,
        type: floatTargets ? HalfFloatType : UnsignedByteType,
      }),
      width * height * bytesPerPixel,
    );
    const geometry = this.scope.own(new BufferGeometry(), 120);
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
    this.material = this.scope.own(
      new ShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        uniforms: {
          image: { value: this.target.texture },
          stepUv: { value: new Vector2(1 / width, 1 / height) },
          gain: { value: 0 },
          threshold: { value: floatTargets ? 1.02 : 0.86 },
        },
        vertexShader: vertexQuad,
        fragmentShader: `${fragmentOutput}
        uniform sampler2D image;
        uniform vec2 stepUv;
        uniform float gain;
        uniform float threshold;
        in vec2 vUv;
        vec3 bright(vec2 uv) {
          vec4 s = texture(image, clamp(uv, vec2(0.0), vec2(1.0)));
          vec3 c = s.rgb;
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float excess = max(lum - threshold, 0.0);
          return c * (excess / max(lum, 0.0001));
        }
        vec3 softTonemap(vec3 c) {
          // Keep standard [0..1] webpage colors untouched; smoothly compress HDR highlights > 1.
          vec3 over = max(c - vec3(1.0), vec3(0.0));
          return min(c, vec3(1.0)) + over / (vec3(1.0) + over);
        }
        void main() {
          vec4 c = texture(image, vUv);
          if (gain <= 0.0005) {
            gl_FragColor = c;
            #include <colorspace_fragment>
            return;
          }
          vec2 d1 = stepUv * 2.2;
          vec2 d2 = stepUv * 4.8;
          vec3 halo = bright(vUv) * 0.08
                    + (bright(vUv + vec2(d1.x, 0.0)) + bright(vUv - vec2(d1.x, 0.0))
                     + bright(vUv + vec2(0.0, d1.y)) + bright(vUv - vec2(0.0, d1.y))) * 0.14
                    + (bright(vUv + vec2(d2.x, d2.y)) + bright(vUv + vec2(-d2.x, d2.y))
                     + bright(vUv + vec2(d2.x, -d2.y)) + bright(vUv + vec2(-d2.x, -d2.y))) * 0.09;
          vec3 rgb = softTonemap(c.rgb + halo * gain);
          gl_FragColor = vec4(rgb, clamp(c.a + dot(halo, vec3(0.3333)) * gain * 0.36, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
      }),
    );
    this.scene.add(new Mesh(geometry, this.material));
  }
  get bytes(): number {
    return this.scope.stats().bytes;
  }
  /** Prepare both the linear scene variant and output shader before playback. */
  async prepare(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: OrthographicCamera,
    check: () => void,
  ): Promise<number> {
    let submitMs = 0;
    const compile = async (scene: Scene, camera: OrthographicCamera) => {
      check();
      const start = performance.now();
      const ready = renderer.compileAsync(scene, camera);
      submitMs += performance.now() - start;
      await ready;
      check();
    };
    try {
      check();
      renderer.initRenderTarget(this.target);
      renderer.setRenderTarget(this.target);
      await compile(scene, camera);
    } finally {
      renderer.setRenderTarget(null);
    }
    await compile(this.scene, this.camera);
    return submitMs;
  }
  render(renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, gain: number): void {
    if (this.closed) return;
    this.material.uniforms['gain']!.value = Math.max(0, Math.min(1, gain));
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.clear();
    this.scope.dispose();
  }
}
