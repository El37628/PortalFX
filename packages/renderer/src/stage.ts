import {
  BufferAttribute,
  BufferGeometry,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type Texture,
} from 'three';

export function createFullscreenQuadGeometry(resources: ResourceScope): BufferGeometry {
  const geometry = resources.own(new BufferGeometry(), 120);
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
  return geometry;
}
import {
  AdaptiveQuality,
  bloomMemoryBytes,
  fitQualityToBudget,
  qualityBudgets,
  renderDimensions,
  selectQuality,
  type Capabilities,
  type RendererPort,
  type ResourceScope,
  type FrameInfo,
} from '@portalfx/core';
import type { Quality, QualityTier } from '@portalfx/contracts';
import { loadSource, type TextureSource } from './texture';
import { SelectiveBloom } from './bloom';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  source: TextureSource;
  width: number;
  height: number;
  dpr: number;
  quality: Quality;
  resources: ResourceScope;
  onContextLost(): void;
}
export class ThreeStage implements RendererPort {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly capabilities: Capabilities;
  readonly renderer: WebGLRenderer;
  readonly policy: AdaptiveQuality;
  source: Texture | undefined;
  readonly hasSource: boolean;
  decodeMs = 0;
  compileMs = 0;
  compileReadyMs = 0;
  aspect = 1;
  postGain = 0;
  postRequested = false;
  postOrigin: readonly [number, number] = [0.5, 0.5];
  postTime = 0;
  private bloom: SelectiveBloom | undefined;
  private input: TextureSource;
  private closed = false;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private previousFrameAt: number | undefined;
  private samples = 0;
  private bufferWidth = 0;
  private bufferHeight = 0;
  private resizes = 0;
  private readonly contextLost = (event: Event) => {
    event.preventDefault();
    if (!this.closed) this.options.onContextLost();
  };

  constructor(private readonly options: StageOptions) {
    this.input = options.source;
    this.hasSource = Boolean(this.input);
    const gl = options.canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: true,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL 2 unavailable');
    this.capabilities = {
      webgl2: true,
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      floatTargets: Boolean(gl.getExtension('EXT_color_buffer_float')),
    };
    const selectedTier = fitQualityToBudget(
      selectQuality(options.quality, this.capabilities),
      options.width,
      options.height,
      options.dpr,
      options.resources.limitBytes,
      this.capabilities.floatTargets,
      this.hasSource,
    );
    this.policy = new AdaptiveQuality(selectedTier);
    this.renderer = new WebGLRenderer({
      canvas: options.canvas,
      context: gl,
      alpha: true,
      antialias: false,
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.debug.onShaderError = () => {
      throw new Error('Bundled shader failed to compile');
    };
    options.resources.own(this);
    options.resources.constrain(qualityBudgets[this.tier].bytes);
    options.canvas.addEventListener('webglcontextlost', this.contextLost);
    this.resize(options.width, options.height, options.dpr);
  }
  get tier(): QualityTier {
    return this.policy.tier;
  }
  async prepare(signal: AbortSignal): Promise<void> {
    const start = performance.now();
    const source = this.input;
    this.input = undefined;
    this.source = await loadSource(
      source,
      qualityBudgets[this.tier],
      this.capabilities.maxTextureSize,
      this.options.resources,
      signal,
    );
    if (signal.aborted || this.closed) throw new Error('cancelled');
    this.decodeMs = performance.now() - start;
  }
  async compile(signal?: AbortSignal): Promise<void> {
    if (this.closed) throw new Error('Disposed renderer');
    const start = performance.now();
    const check = () => {
      if (this.closed || signal?.aborted) throw new Error('Cancelled shader preparation');
    };
    check();
    const ready = this.renderer.compileAsync(this.scene, this.camera);
    this.compileMs = performance.now() - start;
    await ready;
    check();
    if (this.postRequested && qualityBudgets[this.tier].postPasses > 0) {
      const bloomBytes = bloomMemoryBytes(
        this.bufferWidth,
        this.bufferHeight,
        this.capabilities.floatTargets,
      );
      const stats = this.options.resources.stats();
      if (stats.bytes + bloomBytes <= this.options.resources.limitBytes) {
        this.compileMs += await this.ensureBloom().prepare(
          this.renderer,
          this.scene,
          this.camera,
          check,
        );
      } else {
        this.postRequested = false;
      }
    }
    this.compileReadyMs = performance.now() - start;
  }
  private ensureBloom(): SelectiveBloom {
    if (!this.bloom) {
      const bloom = new SelectiveBloom(
        this.options.resources,
        this.bufferWidth,
        this.bufferHeight,
        this.capabilities.floatTargets,
      );
      this.options.resources.estimate(bloom, bloom.bytes);
      this.bloom = bloom;
    }
    return this.bloom;
  }
  frame(frame: FrameInfo): void {
    // Measure observed intervals, not simulation dt. Ignore first-use compilation.
    if (frame.deltaMs > 0) {
      const at = performance.now();
      if (this.previousFrameAt !== undefined && ++this.samples > 6) {
        const previous = this.tier;
        this.policy.sample(at - this.previousFrameAt);
        if (previous !== this.tier) this.resize(this.width, this.height, this.dpr);
      }
      this.previousFrameAt = at;
    } else this.previousFrameAt = undefined;
  }
  resize(width: number, height: number, dpr: number): void {
    if (this.closed) return;
    const size = renderDimensions(width, height, dpr, qualityBudgets[this.tier]);
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.aspect = width / height;
    if (this.bloom && qualityBudgets[this.tier].postPasses === 0) {
      this.options.resources.release(this.bloom);
      this.bloom = undefined;
    }
    // ResizeObserver can repeat a notification, and different CSS sizes/DPRs
    // can map to the same capped buffer. Preserve the existing GL attachments.
    if (size.width === this.bufferWidth && size.height === this.bufferHeight) return;
    this.options.resources.estimate(this, size.width * size.height * 8);
    if (this.bloom) {
      this.options.resources.release(this.bloom);
      this.bloom = undefined;
    }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size.width, size.height, false);
    this.bufferWidth = size.width;
    this.bufferHeight = size.height;
    this.resizes++;
  }
  render(): void {
    if (this.closed) throw new Error('Disposed renderer');
    this.renderer.info.reset();
    if (this.postRequested && qualityBudgets[this.tier].postPasses > 0 && this.postGain > 0) {
      this.ensureBloom().render(
        this.renderer,
        this.scene,
        this.camera,
        this.postGain,
        this.postOrigin,
        this.postTime,
      );
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }
  metrics() {
    return {
      tier: this.tier,
      width: this.options.canvas.width,
      height: this.options.canvas.height,
      particles: qualityBudgets[this.tier].particles,
      drawCalls: this.renderer.info.render.calls,
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
      postPasses: this.bloom ? 1 : 0,
      estimatedBytes: this.options.resources.stats().bytes,
      resizes: this.resizes,
      compileReadyMs: this.compileReadyMs,
    };
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.input = undefined;
    this.source = undefined;
    this.options.canvas.removeEventListener('webglcontextlost', this.contextLost);
    this.scene.clear();
    this.renderer.setRenderTarget(null);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
