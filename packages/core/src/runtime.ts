import { runtimeRequestSchema, type RuntimeRequest } from '@portalfx/contracts';
import {
  PortalFxError,
  seededRandom,
  type AudioPort,
  type Disposable,
  type FrameInfo,
  type RendererPort,
} from './index';
import { PlaybackClock } from './time';
import { FrameSamples } from './frame-samples';
import { ResourceScope, type ResourceStats } from './resources';

export interface Scheduler {
  now(): number;
  request(frame: (timestamp: number) => void): number;
  cancel(id: number): void;
  timer(callback: () => void, ms: number): number;
  clearTimer(id: number): void;
}
export interface StageContext<R extends RendererPort> {
  renderer: R;
  resources: ResourceScope;
  random: () => number;
}
export interface RuntimeEffect extends Disposable {
  prepare(signal: AbortSignal): Promise<void>;
  update(frame: FrameInfo): void;
}
export interface RuntimeDefinition<R extends RendererPort> {
  id: RuntimeRequest['id'];
  stages: readonly RuntimeRequest['stage'][];
  create(context: StageContext<R>, request: RuntimeRequest): RuntimeEffect;
}
export class EffectRegistry<R extends RendererPort> {
  private readonly definitions = new Map<RuntimeRequest['id'], RuntimeDefinition<R>>();
  register(definition: RuntimeDefinition<R>): this {
    if (this.definitions.has(definition.id)) throw new PortalFxError('invalid-data');
    this.definitions.set(definition.id, definition);
    return this;
  }
  get(request: RuntimeRequest): RuntimeDefinition<R> {
    const definition = this.definitions.get(request.id);
    if (!definition || !definition.stages.includes(request.stage))
      throw new PortalFxError('unsupported');
    return definition;
  }
  ids(): readonly RuntimeRequest['id'][] {
    return [...this.definitions.keys()];
  }
}
export type PlaybackState =
  'preparing' | 'paused' | 'playing' | 'completed' | 'cancelled' | 'failed';
export type PlaybackOutcome = 'completed' | 'cancelled' | 'failed';
export interface PlaybackMetrics {
  state: PlaybackState;
  elapsedMs: number;
  progress: number;
  frames: number;
  prepareMs: number;
  firstFrameMs: number;
  frameP50Ms: number;
  frameP95Ms: number;
  resources: Readonly<ResourceStats>;
}
export interface PlaybackOptions<R extends RendererPort> {
  request: unknown;
  renderer: R;
  registry: EffectRegistry<R>;
  scheduler: Scheduler;
  resources: ResourceScope;
  audio?: AudioPort;
  autoplay?: boolean;
  prepareTimeoutMs?: number;
  onFrame?: (frame: FrameInfo) => void;
  onMetrics?: (metrics: PlaybackMetrics) => void;
}

/** One scheduler/RAF owner per playback. Effects never start their own clock. */
export class Playback<R extends RendererPort> {
  readonly ready: Promise<boolean>;
  readonly finished: Promise<PlaybackOutcome>;
  readonly request: RuntimeRequest;
  private state: PlaybackState = 'preparing';
  private readonly abort = new AbortController();
  private readonly clock: PlaybackClock;
  private readonly instance: RuntimeEffect;
  private raf: number | undefined;
  private watchdog: number | undefined;
  private resolveReady!: (value: boolean) => void;
  private resolveFinished!: (value: PlaybackOutcome) => void;
  private frame: FrameInfo;
  private frames = 0;
  private prepareMs = 0;
  private firstFrameMs = 0;
  private lastFrameAt: number | undefined;
  private readonly intervals = new FrameSamples();
  private notifiedAt = -Infinity;
  private wantsPlay: boolean;
  private readonly start: number;

  constructor(private readonly options: PlaybackOptions<R>) {
    const parsed = runtimeRequestSchema.safeParse(options.request);
    if (!parsed.success) {
      options.resources.own(options.renderer);
      if (options.audio) options.resources.own(options.audio);
      options.resources.dispose();
      throw new PortalFxError('invalid-data');
    }
    this.request = parsed.data;
    this.clock = new PlaybackClock(this.request.durationMs);
    this.frame = this.clock.seek(0);
    this.wantsPlay = options.autoplay ?? true;
    this.start = options.scheduler.now();
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    this.finished = new Promise((resolve) => {
      this.resolveFinished = resolve;
    });
    try {
      options.resources.own(options.renderer);
      if (options.audio) options.resources.own(options.audio);
      this.instance = options.registry.get(this.request).create(
        {
          renderer: options.renderer,
          resources: options.resources,
          random: seededRandom(this.request.seed),
        },
        this.request,
      );
    } catch (error) {
      options.resources.dispose();
      throw error;
    }
    const timeout = Math.max(1, Math.min(5000, options.prepareTimeoutMs ?? 1000));
    this.watchdog = options.scheduler.timer(() => this.finish('failed'), timeout);
    void this.prepare();
  }
  private async prepare(): Promise<void> {
    try {
      await this.instance.prepare(this.abort.signal);
      if (this.state !== 'preparing') return;
      if (this.watchdog !== undefined) this.options.scheduler.clearTimer(this.watchdog);
      this.watchdog = undefined;
      this.prepareMs = this.options.scheduler.now() - this.start;
      this.state = 'paused';
      this.draw(this.frame);
      this.firstFrameMs = this.options.scheduler.now() - this.start;
      this.resolveReady(true);
      if (this.wantsPlay) this.play();
      this.notify(true);
    } catch {
      this.finish('failed');
    }
  }
  private draw(frame: FrameInfo): void {
    this.instance.update(frame);
    this.options.renderer.render();
    this.frame = frame;
    this.frames++;
    this.options.audio?.advance(frame.elapsedMs, this.state === 'playing');
    this.options.onFrame?.(frame);
  }
  private tick = (timestamp: number): void => {
    this.raf = undefined;
    if (this.state !== 'playing') return;
    try {
      if (this.lastFrameAt !== undefined) {
        this.intervals.add(Math.max(0, timestamp - this.lastFrameAt));
      }
      this.lastFrameAt = timestamp;
      this.draw(this.clock.tick(timestamp));
      if (this.state !== 'playing') return;
      if (this.frame.progress >= 1) {
        this.finish('completed');
        return;
      }
      this.notify(false);
      if (this.state === 'playing') this.raf = this.options.scheduler.request(this.tick);
    } catch {
      this.finish('failed');
    }
  };
  play(): void {
    if (this.state === 'preparing') {
      this.wantsPlay = true;
      return;
    }
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.clock.resetTimestamp();
    this.lastFrameAt = undefined;
    this.raf = this.options.scheduler.request(this.tick);
    this.notify(true);
  }
  pause(): void {
    this.wantsPlay = false;
    if (this.state !== 'playing') return;
    this.state = 'paused';
    if (this.raf !== undefined) this.options.scheduler.cancel(this.raf);
    this.raf = undefined;
    this.clock.resetTimestamp();
    this.lastFrameAt = undefined;
    this.options.audio?.stop();
    this.notify(true);
  }
  seek(elapsedMs: number): void {
    if (this.state !== 'paused' && this.state !== 'playing') return;
    this.pause();
    try {
      this.draw(this.clock.seek(elapsedMs));
      this.notify(true);
    } catch {
      this.finish('failed');
    }
  }
  resize(width: number, height: number, dpr: number): void {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    try {
      this.options.renderer.resize(width, height, dpr);
      this.draw(this.frame);
      this.notify(true);
    } catch {
      this.finish('failed');
    }
  }
  cancel(reason = 'cancelled'): void {
    this.finish('cancelled', reason);
  }
  fail(): void {
    this.finish('failed');
  }
  private finish(outcome: PlaybackOutcome, reason: string = outcome): void {
    if (['completed', 'cancelled', 'failed'].includes(this.state)) return;
    this.state = outcome;
    this.abort.abort(reason);
    if (this.raf !== undefined) this.options.scheduler.cancel(this.raf);
    if (this.watchdog !== undefined) this.options.scheduler.clearTimer(this.watchdog);
    this.raf = undefined;
    this.watchdog = undefined;
    try {
      this.instance.dispose();
    } catch {
      /* Ownership scope still releases every resource. */
    }
    this.options.resources.dispose();
    this.resolveReady(false);
    this.resolveFinished(outcome);
    this.notify(true);
  }
  metrics(): PlaybackMetrics {
    const intervals = this.intervals.summary();
    return {
      state: this.state,
      ...this.frame,
      frames: this.frames,
      prepareMs: this.prepareMs,
      firstFrameMs: this.firstFrameMs,
      frameP50Ms: intervals.p50,
      frameP95Ms: intervals.p95,
      resources: this.options.resources.stats(),
    };
  }
  private notify(force: boolean): void {
    const now = this.options.scheduler.now();
    if (force || now - this.notifiedAt >= 100) {
      this.notifiedAt = now;
      try {
        this.options.onMetrics?.(this.metrics());
      } catch {
        /* Observers cannot strand playback. */
      }
    }
  }
}
