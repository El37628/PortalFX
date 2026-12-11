import { Playback, ResourceScope, type PlaybackMetrics } from '@portalfx/core';
import { LocalAudio } from '@portalfx/audio';
import {
  defaultEffectParams,
  type EffectId,
  type EffectStage,
  type Quality,
  type RuntimeRequest,
} from '@portalfx/contracts';
import { createEffectsRegistry } from '@portalfx/effects';
import { drawSyntheticPage, type FixtureTheme } from '@portalfx/fixtures';
import { ThreeStage, browserScheduler } from '@portalfx/renderer';

export interface WorkbenchMetrics extends PlaybackMetrics {
  decodeMs: number;
  compileMs: number;
  renderer: ReturnType<ThreeStage['metrics']>;
}
export type WorkbenchEffectId = RuntimeRequest['id'];
export interface WorkbenchOptions {
  host: HTMLElement;
  effectId: WorkbenchEffectId;
  stage: EffectStage;
  theme: FixtureTheme;
  seed: number;
  quality: Quality;
  durationMs: number;
  originUv: readonly [number, number];
  params: Readonly<Record<string, number | boolean | string>>;
  bloom: boolean;
  sound: boolean;
  onMetrics(metrics: WorkbenchMetrics): void;
}

function drawArrivalBackdrop(canvas: HTMLCanvasElement, theme: FixtureTheme, seed: number): void {
  drawSyntheticPage(canvas, theme === 'light' ? 'dark' : 'light', seed);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = theme === 'light' ? 'rgba(8, 13, 22, 0.28)' : 'rgba(242, 240, 233, 0.22)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = theme === 'light' ? '#9eabff' : '#172a34';
  ctx.font = 'bold 14px system-ui';
  ctx.fillText('SYNTHETIC DESTINATION SURFACE · PROCEDURAL ARRIVAL REVEAL', 58, 42);
}

export class Workbench {
  private readonly source = document.createElement('canvas');
  private current:
    | {
        playback: Playback<ThreeStage>;
        stage: ThreeStage;
        canvas: HTMLCanvasElement;
        audio: LocalAudio;
      }
    | undefined;
  private readonly resize: ResizeObserver;
  private closed = false;
  private generation = 0;
  private seekTarget = 0;
  constructor(private readonly options: WorkbenchOptions) {
    if (options.stage === 'arrival') {
      drawArrivalBackdrop(this.source, options.theme, options.seed);
    } else {
      drawSyntheticPage(this.source, options.theme, options.seed);
    }
    this.source.style.cssText = 'display:block;width:100%;height:100%;';
    this.source.dataset.fixtureTheme = options.theme;
    options.host.replaceChildren(this.source);
    this.resize = new ResizeObserver(() => {
      const current = this.current;
      if (current)
        current.playback.resize(
          options.host.clientWidth,
          options.host.clientHeight,
          devicePixelRatio,
        );
    });
    this.resize.observe(options.host);
    try {
      this.start(false);
    } catch (error) {
      this.resize.disconnect();
      this.closed = true;
      throw error;
    }
  }
  private buildRequest(tier: 'low' | 'medium' | 'high'): RuntimeRequest {
    const base = {
      stage: this.options.stage,
      seed: this.options.seed,
      durationMs: this.options.durationMs,
      originUv: [this.options.originUv[0], this.options.originUv[1]] as [number, number],
      direction: 1 as const,
      quality: tier,
    };
    if (this.options.effectId === 'texture-probe') {
      return {
        ...base,
        id: 'texture-probe',
        params: {
          strength: Number(this.options.params['strength'] ?? 0.35),
          particles: Boolean(this.options.params['particles'] ?? true),
          bloom: this.options.bloom,
        },
      };
    }
    const defaults = defaultEffectParams(this.options.effectId as EffectId);
    return {
      ...base,
      id: this.options.effectId,
      params: {
        ...defaults,
        ...this.options.params,
        bloom: this.options.bloom,
      },
    } as RuntimeRequest;
  }
  private start(autoplay: boolean): void {
    if (this.closed) return;
    this.current?.playback.cancel('replaced');
    this.current?.canvas.remove();
    this.current = undefined;
    const generation = ++this.generation,
      resources = new ResourceScope();
    const canvas = document.createElement('canvas');
    canvas.dataset.engineOutput = this.options.effectId;
    canvas.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%;';
    this.options.host.append(canvas);
    const audio = new LocalAudio(
      this.options.sound,
      0.25,
      this.options.effectId,
      this.options.stage,
      this.options.durationMs,
    );
    if (autoplay) audio.unlock(); // Synchronous user gesture before any async preparation.
    try {
      const owner: { playback?: Playback<ThreeStage> } = {};
      const stage = new ThreeStage({
        canvas,
        source: this.options.stage === 'arrival' ? undefined : this.source,
        width: this.options.host.clientWidth,
        height: this.options.host.clientHeight,
        dpr: devicePixelRatio,
        quality: this.options.quality,
        resources,
        onContextLost: () => owner.playback?.fail(),
      });
      const playback = new Playback({
        request: this.buildRequest(stage.tier),
        registry: createEffectsRegistry(),
        renderer: stage,
        resources,
        scheduler: browserScheduler,
        audio,
        autoplay,
        prepareTimeoutMs: 1500,
        onMetrics: (metrics) => {
          if (this.closed || generation !== this.generation) return;
          this.options.onMetrics({
            ...metrics,
            decodeMs: stage.decodeMs,
            compileMs: stage.compileMs,
            renderer: stage.metrics(),
          });
        },
      });
      owner.playback = playback;
      this.current = { playback, stage, canvas, audio };
      // Shader readiness now spans browser tasks. Publish the real preparing
      // state immediately so controls/observers cannot mistake it for idle.
      this.options.onMetrics({
        ...playback.metrics(),
        decodeMs: stage.decodeMs,
        compileMs: stage.compileMs,
        renderer: stage.metrics(),
      });
      void playback.ready.then((ready) => {
        if (!ready || this.closed || generation !== this.generation) return;
        this.source.dataset.firstFrameMs = String(playback!.metrics().firstFrameMs);
        if (!autoplay) playback!.seek(this.seekTarget);
      });
      void playback.finished.then(() => canvas.remove());
    } catch (error) {
      resources.dispose();
      audio.dispose();
      canvas.remove();
      throw error;
    }
  }
  replay(): void {
    this.seekTarget = 0;
    this.start(true);
  }
  play(): void {
    const state = this.current?.playback.metrics().state;
    if (state === 'paused') {
      this.current?.audio.unlock();
      this.current?.playback.play();
    } else this.replay();
  }
  pause(): void {
    this.current?.playback.pause();
  }
  seek(elapsedMs: number): void {
    this.seekTarget = elapsedMs;
    const current = this.current,
      state = current?.playback.metrics().state;
    if (state === 'paused' || state === 'playing') current?.playback.seek(elapsedMs);
    else if (state !== 'preparing') this.start(false);
  }
  cancel(): void {
    this.current?.playback.cancel();
  }
  async exportFrame(): Promise<Blob> {
    if (this.closed) throw new Error('Closed workbench');
    this.seek(this.current?.playback.metrics().elapsedMs ?? 0);
    const current = this.current;
    if (!current || !(await current.playback.ready)) throw new Error('No prepared frame');
    current.playback.seek(this.seekTarget);
    // This path has only the original synthetic canvas as input; never page pixels.
    const png = current.canvas.toDataURL('image/png');
    return (await fetch(png)).blob();
  }
  dispose(): void {
    if (this.closed) return;
    this.resize.disconnect();
    this.current?.playback.cancel('hidden or replaced');
    this.closed = true;
    this.generation++;
    this.current = undefined;
    this.options.host.replaceChildren();
    this.source.width = 0;
    this.source.height = 0;
  }
}
