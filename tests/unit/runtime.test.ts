import { describe, expect, it, vi } from 'vitest';
import {
  AdaptiveQuality,
  EffectRegistry,
  FixedStepper,
  Playback,
  PlaybackClock,
  ResourceScope,
  ballistic,
  envelope,
  frameAt,
  qualityBudgets,
  renderDimensions,
  selectQuality,
  textureDimensions,
  type RendererPort,
  type RuntimeDefinition,
  type Scheduler,
} from '@portalfx/core';
import { probeRequestSchema, runtimeRequestSchema, presetSchema } from '@portalfx/contracts';

class ManualScheduler implements Scheduler {
  time = 0;
  id = 0;
  frames = new Map<number, (timestamp: number) => void>();
  timers = new Map<number, { at: number; run: () => void }>();
  now = () => this.time;
  request = (callback: (timestamp: number) => void) => {
    const id = ++this.id;
    this.frames.set(id, callback);
    return id;
  };
  cancel = (id: number) => {
    this.frames.delete(id);
  };
  timer = (run: () => void, ms: number) => {
    const id = ++this.id;
    this.timers.set(id, { at: this.time + ms, run });
    return id;
  };
  clearTimer = (id: number) => {
    this.timers.delete(id);
  };
  tick(ms: number) {
    this.time += ms;
    for (const [id, timer] of [...this.timers])
      if (timer.at <= this.time) {
        this.timers.delete(id);
        timer.run();
      }
    const callbacks = [...this.frames];
    this.frames.clear();
    for (const [, callback] of callbacks) callback(this.time);
  }
}
const request = {
  id: 'texture-probe',
  stage: 'in-place',
  seed: 159,
  durationMs: 400,
  originUv: [0.5, 0.5],
  quality: 'low',
  params: { strength: 0.3, particles: true, bloom: false },
};
function setup(overrides: Partial<RuntimeDefinition<RendererPort>> = {}, autoplay = false) {
  const scheduler = new ManualScheduler(),
    resources = new ResourceScope();
  const renderer = { render: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
  const effect = { prepare: vi.fn(async () => undefined), update: vi.fn(), dispose: vi.fn() };
  const definition: RuntimeDefinition<RendererPort> = {
    id: 'texture-probe',
    stages: ['in-place'],
    create: () => effect,
    ...overrides,
  };
  const registry = new EffectRegistry<RendererPort>().register(definition);
  const playback = new Playback({
    request,
    renderer,
    resources,
    scheduler,
    registry,
    autoplay,
    prepareTimeoutMs: 100,
  });
  return { playback, renderer, resources, scheduler, effect, registry };
}

describe('runtime lifecycle with a manual platform scheduler', () => {
  it('renders the exact initial frame once, owns one RAF while playing and frees everything on completion', async () => {
    const { playback, renderer, resources, scheduler, effect } = setup();
    expect(await playback.ready).toBe(true);
    expect(effect.update).toHaveBeenLastCalledWith({ elapsedMs: 0, deltaMs: 0, progress: 0 });
    expect(renderer.render).toHaveBeenCalledOnce();
    expect(scheduler.frames.size).toBe(0);
    expect(scheduler.timers.size).toBe(0);
    playback.play();
    playback.play();
    expect(scheduler.frames.size).toBe(1);
    for (let i = 0; i < 30; i++) scheduler.tick(20);
    expect(await playback.finished).toBe('completed');
    expect(scheduler.frames.size).toBe(0);
    expect(resources.stats()).toMatchObject({ live: 0, bytes: 0, errors: 0 });
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(effect.dispose).toHaveBeenCalledOnce();
    playback.cancel();
    playback.play();
    playback.seek(100);
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });
  it('pauses without a ticker, scrubs deterministically and ignores paused wall time on resume', async () => {
    const { playback, scheduler, effect } = setup();
    await playback.ready;
    playback.play();
    scheduler.tick(20);
    scheduler.tick(20);
    playback.pause();
    const frame = playback.metrics().elapsedMs;
    scheduler.tick(5000);
    expect(playback.metrics().elapsedMs).toBe(frame);
    expect(scheduler.frames.size).toBe(0);
    playback.seek(200);
    expect(effect.update).toHaveBeenLastCalledWith({ elapsedMs: 200, deltaMs: 0, progress: 0.5 });
    playback.seek(100);
    playback.seek(200);
    expect(effect.update).toHaveBeenLastCalledWith({ elapsedMs: 200, deltaMs: 0, progress: 0.5 });
    playback.play();
    scheduler.tick(20);
    expect(playback.metrics().elapsedMs).toBe(200);
    scheduler.tick(20);
    expect(playback.metrics().elapsedMs).toBe(220);
    playback.cancel();
    expect(await playback.finished).toBe('cancelled');
  });
  it('cancels pending prepare and disposes a late resource rather than rendering stale output', async () => {
    let resolve!: () => void;
    const late = { dispose: vi.fn() };
    let owned: ResourceScope | undefined;
    const { playback, scheduler, renderer } = setup({
      create: (context) => {
        owned = context.resources;
        return {
          prepare: async () => {
            await new Promise<void>((done) => {
              resolve = done;
            });
            context.resources.own(late);
          },
          update: vi.fn(),
          dispose: vi.fn(),
        };
      },
    });
    playback.cancel('hidden');
    expect(await playback.ready).toBe(false);
    expect(await playback.finished).toBe('cancelled');
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(late.dispose).toHaveBeenCalledOnce();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(owned?.stats().live).toBe(0);
    expect(scheduler.frames.size).toBe(0);
  });
  it('prepare watchdog settles even when prepare never resolves', async () => {
    const { playback, scheduler, resources } = setup({
      create: () => ({
        prepare: () => new Promise(() => undefined),
        update: vi.fn(),
        dispose: vi.fn(),
      }),
    });
    scheduler.tick(101);
    expect(await playback.ready).toBe(false);
    expect(await playback.finished).toBe('failed');
    expect(resources.stats().live).toBe(0);
    expect(scheduler.timers.size).toBe(0);
  });
  it('fails closed on render/update/context failures with idempotent cleanup', async () => {
    const { playback, renderer, scheduler, resources } = setup();
    await playback.ready;
    renderer.render.mockImplementation(() => {
      throw new Error('context lost');
    });
    playback.play();
    scheduler.tick(16);
    expect(await playback.finished).toBe('failed');
    playback.fail();
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(resources.stats().live).toBe(0);
  });
  it('registry validates unique bundled definitions and refuses unknown/unsupported stages', async () => {
    const { registry, playback } = setup();
    await playback.ready;
    expect(() =>
      registry.register({
        id: 'texture-probe',
        stages: ['arrival'],
        create: () => {
          throw new Error();
        },
      }),
    ).toThrow();
    expect(() => registry.get(probeRequestSchema.parse({ ...request, stage: 'arrival' }))).toThrow(
      'unsupported',
    );
    expect(() =>
      registry.get(runtimeRequestSchema.parse({ ...request, id: 'black-hole', params: {} })),
    ).toThrow('unsupported');
    playback.cancel();
  });
  it('invalid requests release the supplied adapter and never start a scheduler', () => {
    const renderer = { render: vi.fn(), resize: vi.fn(), dispose: vi.fn() },
      audio = { advance: vi.fn(), stop: vi.fn(), dispose: vi.fn() },
      resources = new ResourceScope(),
      scheduler = new ManualScheduler();
    expect(
      () =>
        new Playback({
          request: { ...request, durationMs: Infinity },
          renderer,
          audio,
          resources,
          scheduler,
          registry: new EffectRegistry(),
        }),
    ).toThrow('invalid-data');
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(audio.dispose).toHaveBeenCalledOnce();
    expect(scheduler.frames.size).toBe(0);
    expect(resources.stats().live).toBe(0);
  });
  it('synchronous cancellation from a frame observer cannot reschedule a frame', async () => {
    const scheduler = new ManualScheduler(),
      resources = new ResourceScope();
    const renderer = { render: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
    const registry = new EffectRegistry<RendererPort>().register({
      id: 'texture-probe',
      stages: ['in-place'],
      create: () => ({
        prepare: async () => undefined,
        update: () => undefined,
        dispose: () => undefined,
      }),
    });
    const playback = new Playback({
      request,
      renderer,
      resources,
      scheduler,
      registry,
      autoplay: false,
      onFrame: () => {
        if (playback.metrics().state === 'playing') playback.cancel('observer cancelled');
      },
    });
    await playback.ready;
    playback.play();
    scheduler.tick(16);
    expect(await playback.finished).toBe('cancelled');
    expect(scheduler.frames.size).toBe(0);
    expect(resources.stats().live).toBe(0);
  });
});

describe('tracked resource ownership', () => {
  it('cleans up in reverse acquisition order, survives disposal errors and rejects over-budget allocations', () => {
    const order: number[] = [];
    const scope = new ResourceScope(100);
    const first = {
        dispose: () => {
          order.push(1);
        },
      },
      second = {
        dispose: () => {
          order.push(2);
          throw new Error('bad dispose');
        },
      };
    scope.own(first, 30);
    scope.own(second, 40);
    scope.own(first, 30);
    expect(scope.stats()).toMatchObject({ live: 2, bytes: 70, created: 2 });
    const excess = { dispose: vi.fn() };
    expect(() => scope.own(excess, 40)).toThrow('budget');
    expect(excess.dispose).toHaveBeenCalledOnce();
    scope.dispose();
    scope.dispose();
    scope.own(first);
    expect(order).toEqual([2, 1]);
    expect(scope.stats()).toMatchObject({
      live: 0,
      bytes: 0,
      created: 3,
      disposed: 3,
      errors: 1,
      peakBytes: 70,
    });
  });
  it('updates estimates without erasing ownership and closes late acquisitions immediately', () => {
    const scope = new ResourceScope(100),
      resource = { dispose: vi.fn() },
      late = { dispose: vi.fn() };
    scope.own(resource, 30);
    scope.estimate(resource, 80);
    expect(() => scope.estimate(resource, 101)).toThrow();
    scope.release(resource);
    scope.release(resource);
    scope.dispose();
    scope.own(late, 20);
    expect(resource.dispose).toHaveBeenCalledOnce();
    expect(late.dispose).toHaveBeenCalledOnce();
    expect(scope.stats()).toMatchObject({ live: 0, bytes: 0, peakBytes: 80 });
  });
});

describe('deterministic time and analytic physics', () => {
  it('clamps large/reversed timestamps and bounds simulation catch-up', () => {
    const clock = new PlaybackClock(1000);
    expect(clock.tick(100).deltaMs).toBe(0);
    expect(clock.tick(1100)).toMatchObject({ elapsedMs: 50, deltaMs: 50 });
    expect(clock.tick(1090).deltaMs).toBe(0);
    expect(frameAt(-1, 1000).progress).toBe(0);
    expect(frameAt(2000, 1000).progress).toBe(1);
    expect(() => frameAt(NaN, 1000)).toThrow();
    const stepper = new FixedStepper(10, 4),
      step = vi.fn();
    expect(stepper.advance(1000, step)).toBe(4);
    expect(step).toHaveBeenCalledTimes(4);
    stepper.reset();
    expect(stepper.advance(9, step)).toBe(0);
  });
  it('analytically seeking backward and forward reproduces the same ballistic position', () => {
    const motion = { x: 0.1, y: 0.2, vx: 0.3, vy: 0.5, gravity: 0.28, spin: 2 };
    const expected = ballistic(motion, 1);
    ballistic(motion, 2);
    ballistic(motion, 0.5);
    expect(ballistic(motion, 1)).toEqual(expected);
    expect(expected).toEqual({ x: 0.4, y: 0.5599999999999999, angle: 2 });
    expect(ballistic(motion, 0)).toMatchObject({ x: 0.1, y: 0.2, angle: 0 });
    expect(envelope(0)).toBe(0);
    expect(envelope(0.5)).toBe(1);
    expect(envelope(1)).toBeLessThan(1e-20);
  });
});

describe('quality caps and degradation', () => {
  const capabilities = { webgl2: true, maxTextureSize: 8192, floatTargets: true };
  it('keeps auto conservative, probes minimum capabilities and uses exact profile caps', () => {
    expect(selectQuality('auto', capabilities)).toBe('low');
    expect(selectQuality('high', { ...capabilities, maxTextureSize: 2048 })).toBe('low');
    expect(() => selectQuality('low', { ...capabilities, webgl2: false })).toThrow();
    for (const budget of Object.values(qualityBudgets)) {
      const size = renderDimensions(7680, 2160, 4, budget);
      expect(size.width * size.height).toBeLessThanOrEqual(budget.maxPixels);
      expect(size.dpr).toBeLessThanOrEqual(budget.maxDpr);
      const texture = textureDimensions(8192, 4096, budget, 2048);
      expect(texture.width).toBeLessThanOrEqual(2048);
      expect(texture.width * texture.height).toBeLessThanOrEqual(budget.texturePixels);
    }
    expect(() => renderDimensions(0, 0, 1, qualityBudgets.low)).toThrow();
  });
  it('degrades only after sustained slow frames and never oscillates back up', () => {
    const quality = new AdaptiveQuality('high');
    for (let i = 0; i < 47; i++) quality.sample(40);
    expect(quality.tier).toBe('high');
    quality.sample(40);
    expect(quality.tier).toBe('medium');
    for (let i = 0; i < 48; i++) quality.sample(40);
    expect(quality.tier).toBe('low');
    for (let i = 0; i < 100; i++) quality.sample(10);
    expect(quality.tier).toBe('low');
  });
  it('keeps the engine study outside release presets and rejects unbounded parameters', () => {
    expect(probeRequestSchema.safeParse(request).success).toBe(true);
    expect(probeRequestSchema.safeParse({ ...request, params: { strength: 2 } }).success).toBe(
      false,
    );
    expect(
      presetSchema.safeParse({
        schemaVersion: 1,
        effectId: 'texture-probe',
        label: 'not a release preset',
        params: {},
      }).success,
    ).toBe(false);
  });
});
