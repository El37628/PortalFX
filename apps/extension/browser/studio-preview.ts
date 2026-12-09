import { LocalAudio } from '@portalfx/audio';
import {
  parseEffectParams,
  type EffectId,
  type EffectStage,
  type Quality,
} from '@portalfx/contracts';
import { Playback, ResourceScope, type PlaybackMetrics } from '@portalfx/core';
import { createEffectsRegistry } from '@portalfx/effects';
import { drawSyntheticPage, fixtureSeed, type FixtureTheme } from '@portalfx/fixtures';
import { ThreeStage, browserScheduler } from '@portalfx/renderer';

export type PreviewAspect = '16:9' | '4:3' | '21:9';
export type PreviewResolution = '720p' | '1080p';

export interface StudioPreviewConfig {
  effectId: EffectId;
  stage: EffectStage;
  quality: Quality;
  durationMs: number;
  params: Record<string, number | boolean | string>;
  theme: FixtureTheme;
  aspect: PreviewAspect;
  resolution: PreviewResolution;
  reducedMotionPreview: boolean;
  soundEnabled: boolean;
  soundVolume: number;
}

export interface StudioPreviewSnapshot {
  state: 'idle' | 'preparing' | 'playing' | 'paused' | 'completed' | 'cancelled' | 'failed';
  progress: number;
  elapsedMs: number;
  durationMs: number;
  frames: number;
  decodeMs: number;
  compileMs: number;
  firstFrameMs: number;
  frameP50Ms: number;
  frameP95Ms: number;
  activeResources: number;
  peakBytes: number;
  tier: string;
  error?: string;
}

export function previewDimensions(
  aspect: PreviewAspect,
  resolution: PreviewResolution,
): { width: number; height: number } {
  const height = resolution === '1080p' ? 1080 : 720;
  if (aspect === '4:3') return { width: Math.round((height * 4) / 3), height };
  if (aspect === '21:9') return { width: Math.round((height * 21) / 9), height };
  return { width: Math.round((height * 16) / 9), height };
}

function renderSourceCanvas(
  theme: FixtureTheme,
  aspect: PreviewAspect,
  resolution: PreviewResolution,
): HTMLCanvasElement {
  const target = previewDimensions(aspect, resolution);
  const scratch = document.createElement('canvas');
  drawSyntheticPage(scratch, theme, fixtureSeed);
  if (target.width === scratch.width && target.height === scratch.height) return scratch;
  const output = document.createElement('canvas');
  output.width = target.width;
  output.height = target.height;
  const ctx = output.getContext('2d');
  if (ctx) {
    const scale = Math.max(target.width / scratch.width, target.height / scratch.height);
    const drawW = scratch.width * scale;
    const drawH = scratch.height * scale;
    const dx = (target.width - drawW) / 2;
    const dy = (target.height - drawH) / 2;
    ctx.drawImage(scratch, dx, dy, drawW, drawH);
  }
  scratch.width = 0;
  scratch.height = 0;
  return output;
}

/**
 * Visible Studio preview runtime controller.
 * Lazy-imported only when Studio's live preview is started, completely separate from React and Chrome APIs.
 */
export class StudioPreviewController {
  private playback: Playback<ThreeStage> | undefined;
  private resources: ResourceScope | undefined;
  private sourceCanvas: HTMLCanvasElement | undefined;
  private hostElement: HTMLElement | undefined;
  private activeCanvas: HTMLCanvasElement | undefined;
  private lastConfig: StudioPreviewConfig | undefined;
  private runToken = 0;

  constructor(private readonly onSnapshot: (snapshot: StudioPreviewSnapshot) => void) {}

  async start(
    host: HTMLElement,
    config: StudioPreviewConfig,
    options: { autoplay?: boolean; seekProgress?: number } = {},
  ): Promise<void> {
    this.stopCurrent();
    this.hostElement = host;
    this.lastConfig = config;
    const token = ++this.runToken;

    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      this.emitIdle('Preview paused while tab is hidden.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'Live WebGL effect preview.');
    canvas.className = 'block h-full w-full object-cover';
    host.replaceChildren(canvas);
    this.activeCanvas = canvas;

    const size = previewDimensions(config.aspect, config.resolution);
    const source = renderSourceCanvas(config.theme, config.aspect, config.resolution);
    this.sourceCanvas = source;
    const resources = new ResourceScope(96 * 1024 * 1024);
    this.resources = resources;

    let threeStage: ThreeStage;
    try {
      threeStage = new ThreeStage({
        canvas,
        source,
        width: size.width,
        height: size.height,
        dpr: Math.min(2, window.devicePixelRatio || 1),
        quality: config.quality,
        resources,
        onContextLost: () => {
          if (this.runToken === token) this.playback?.fail();
        },
      });
    } catch {
      resources.dispose();
      this.releaseSource();
      this.onSnapshot({
        state: 'failed',
        progress: 0,
        elapsedMs: 0,
        durationMs: config.durationMs,
        frames: 0,
        decodeMs: 0,
        compileMs: 0,
        firstFrameMs: 0,
        frameP50Ms: 0,
        frameP95Ms: 0,
        activeResources: 0,
        peakBytes: 0,
        tier: 'low',
        error: 'WebGL2 preview is unavailable in this browser context.',
      });
      return;
    }
    const audio = config.soundEnabled
      ? new LocalAudio(true, config.soundVolume, config.effectId, config.stage, config.durationMs)
      : undefined;
    // Unlock audio synchronously inside user-gesture invocation before awaits.
    audio?.unlock();

    const autoplay = options.autoplay ?? !config.reducedMotionPreview;
    const params = parseEffectParams(config.effectId, config.params);
    const playback = new Playback({
      request: {
        id: config.effectId,
        stage: config.stage,
        seed: fixtureSeed,
        durationMs: config.durationMs,
        originUv: [0.5, 0.5],
        quality: threeStage.tier,
        params,
      } as unknown,
      renderer: threeStage,
      registry: createEffectsRegistry(),
      resources,
      scheduler: browserScheduler,
      ...(audio ? { audio } : {}),
      autoplay: false,
      prepareTimeoutMs: 2500,
      onMetrics: (metrics) => {
        if (this.runToken !== token) return;
        this.emitMetrics(metrics, config.durationMs, threeStage);
      },
    });
    this.playback = playback;

    const ready = await playback.ready;
    if (this.runToken !== token) return;
    if (!ready) return;

    if (options.seekProgress !== undefined) {
      playback.seek(Math.max(0, Math.min(1, options.seekProgress)) * config.durationMs);
    } else if (config.reducedMotionPreview) {
      playback.seek(config.durationMs * 0.55);
    } else if (autoplay) {
      playback.play();
    }

    void playback.finished.then(() => {
      if (this.runToken === token) {
        this.releaseSource();
      }
    });
  }

  pause(): void {
    this.playback?.pause();
  }

  resume(): void {
    if (!this.playback || !this.lastConfig || !this.hostElement) return;
    const currentState = this.playback.metrics().state;
    if (currentState === 'paused') {
      this.playback.play();
    } else if (currentState === 'completed' || currentState === 'cancelled') {
      void this.start(this.hostElement, this.lastConfig, { autoplay: true });
    }
  }

  seek(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    if (this.playback) {
      const state = this.playback.metrics().state;
      if (state === 'paused' || state === 'playing') {
        this.playback.seek(clamped * this.playback.request.durationMs);
        return;
      }
    }
    if (this.lastConfig && this.hostElement) {
      void this.start(this.hostElement, this.lastConfig, {
        autoplay: false,
        seekProgress: clamped,
      });
    }
  }

  cancel(): void {
    this.stopCurrent();
    this.emitIdle();
  }

  dispose(): void {
    this.runToken++;
    this.stopCurrent();
  }

  private stopCurrent(): void {
    const active = this.playback;
    this.playback = undefined;
    try {
      active?.cancel();
    } catch {
      /* Ignore already finished playback. */
    }
    try {
      this.resources?.dispose();
    } catch {
      /* Ignore cleanup failure. */
    }
    this.resources = undefined;
    if (this.activeCanvas) {
      this.activeCanvas.width = 0;
      this.activeCanvas.height = 0;
      this.activeCanvas.remove();
      this.activeCanvas = undefined;
    }
    this.hostElement?.replaceChildren();
    this.releaseSource();
  }

  private releaseSource(): void {
    if (this.sourceCanvas) {
      this.sourceCanvas.width = 0;
      this.sourceCanvas.height = 0;
      this.sourceCanvas = undefined;
    }
  }

  private emitIdle(error?: string): void {
    const durationMs = this.lastConfig?.durationMs ?? 550;
    this.onSnapshot({
      state: 'idle',
      progress: 0,
      elapsedMs: 0,
      durationMs,
      frames: 0,
      decodeMs: 0,
      compileMs: 0,
      firstFrameMs: 0,
      frameP50Ms: 0,
      frameP95Ms: 0,
      activeResources: 0,
      peakBytes: 0,
      tier: 'low',
      ...(error ? { error } : {}),
    });
  }

  private emitMetrics(metrics: PlaybackMetrics, durationMs: number, stage: ThreeStage): void {
    this.onSnapshot({
      state: metrics.state,
      progress: Math.max(0, Math.min(1, metrics.elapsedMs / Math.max(1, durationMs))),
      elapsedMs: Math.round(metrics.elapsedMs),
      durationMs,
      frames: metrics.frames,
      decodeMs: Math.round(stage.decodeMs),
      compileMs: Math.round(stage.compileMs),
      firstFrameMs: Math.round(metrics.firstFrameMs),
      frameP50Ms: Number(metrics.frameP50Ms.toFixed(1)),
      frameP95Ms: Number(metrics.frameP95Ms.toFixed(1)),
      activeResources: metrics.resources.live,
      peakBytes: metrics.resources.peakBytes,
      tier: stage.tier,
    });
  }
}
