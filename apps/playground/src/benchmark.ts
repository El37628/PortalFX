import {
  defaultEffectParams,
  type EffectId,
  type EffectStage,
  type QualityTier,
} from '@portalfx/contracts';
import { Playback, ResourceScope, seededRandom } from '@portalfx/core';
import { buildVoronoiFracture, createEffectsRegistry, ShatterSimulation } from '@portalfx/effects';
import { drawSyntheticPage } from '@portalfx/fixtures';
import { ThreeStage, browserScheduler } from '@portalfx/renderer';

interface Scenario {
  effectId: EffectId;
  quality: QualityTier;
  width: number;
  height: number;
  dpr: number;
  durationMs: number;
  stage?: EffectStage;
  bloom: boolean;
  physicsMode?: 'analytic' | 'impulse';
  density?: number;
  limitBytes?: number;
}
let shaderLinks = 0;
const originalLink = WebGL2RenderingContext.prototype.linkProgram;
WebGL2RenderingContext.prototype.linkProgram = function (program) {
  shaderLinks++;
  return originalLink.call(this, program);
};
function prepare(config: Scenario) {
  const resources = new ResourceScope(config.limitBytes);
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `display:block;width:${config.width}px;height:${config.height}px`;
  document.body.replaceChildren(canvas);
  const source = document.createElement('canvas');
  drawSyntheticPage(source, 'light', 159);
  let playback: Playback<ThreeStage> | undefined;
  const start = performance.now();
  try {
    const stage = new ThreeStage({
      canvas,
      source: config.stage === 'arrival' ? undefined : source,
      width: config.width,
      height: config.height,
      dpr: config.dpr,
      quality: config.quality,
      resources,
      onContextLost: () => playback?.fail(),
    });
    playback = new Playback({
      request: {
        id: config.effectId,
        stage: config.stage ?? 'in-place',
        seed: 159,
        quality: stage.tier,
        durationMs: config.durationMs,
        originUv: [0.5, 0.5],
        params: {
          ...defaultEffectParams(config.effectId),
          bloom: config.bloom,
          ...(config.effectId === 'reality-shatter'
            ? {
                physicsMode: config.physicsMode ?? 'analytic',
                ...(config.density ? { density: config.density } : {}),
              }
            : {}),
        },
      },
      renderer: stage,
      resources,
      registry: createEffectsRegistry(),
      scheduler: browserScheduler,
      autoplay: false,
      prepareTimeoutMs: 5000,
    });
    return {
      playback,
      stage,
      canvas,
      resources,
      start,
      dispose() {
        playback?.cancel();
        resources.dispose();
        canvas.remove();
        source.width = 0;
        source.height = 0;
      },
    };
  } catch (error) {
    resources.dispose();
    canvas.remove();
    source.width = 0;
    source.height = 0;
    throw error;
  }
}

const api = {
  async cancelPreparing(config: Scenario) {
    const owner = prepare(config);
    const original = owner.stage.renderer.compileAsync.bind(owner.stage.renderer);
    let entered!: () => void, release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    let submitted: Promise<unknown> | undefined;
    // Actual GL compilation runs; delay only its completion delivery to expose
    // cancellation while ThreeStage is awaiting readiness.
    owner.stage.renderer.compileAsync = (...args) => {
      calls++;
      const ready = original(...args);
      submitted = ready;
      entered();
      return ready.then(async (scene) => {
        await delivery;
        return scene;
      });
    };
    try {
      await started;
      owner.playback.cancel();
      release();
      await submitted;
      await owner.playback.ready;
      await new Promise((resolve) => setTimeout(resolve, 0));
      return { calls, metrics: owner.playback.metrics() };
    } finally {
      release();
      owner.dispose();
    }
  },
  async run(config: Scenario) {
    const owner = prepare(config);
    const tasks: number[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push(entry.duration);
    });
    observer.observe({ type: 'longtask', buffered: false });
    try {
      if (!(await owner.playback.ready)) throw new Error('Benchmark preparation failed');
      const readyMs = performance.now() - owner.start;
      const linksAtReady = shaderLinks;
      owner.playback.play();
      if ((await owner.playback.finished) !== 'completed')
        throw new Error('Benchmark playback failed');
      // Deliver task observations after terminal cleanup; never count polling/evaluation time as GPU time.
      await new Promise((resolve) => setTimeout(resolve, 0));
      return {
        ...config,
        readyMs,
        wallMs: performance.now() - owner.start,
        decodeMs: owner.stage.decodeMs,
        compileMs: owner.stage.compileMs,
        metrics: owner.playback.metrics(),
        renderer: owner.stage.metrics(),
        longTasks: tasks,
        shaderLinksDuringPlayback: shaderLinks - linksAtReady,
      };
    } finally {
      observer.disconnect();
      owner.dispose();
    }
  },
  async frame(config: Scenario, progress: number) {
    const owner = prepare(config);
    try {
      if (!(await owner.playback.ready)) throw new Error('Frame preparation failed');
      owner.playback.seek(config.durationMs * progress);
      return owner.canvas.toDataURL('image/png');
    } finally {
      owner.dispose();
    }
  },
  async lifecycle(config: Scenario, cycles = 100) {
    let peakBytes = 0;
    for (let i = 0; i < cycles; i++) {
      const owner = prepare(config);
      try {
        if (!(await owner.playback.ready)) throw new Error('Cycle preparation failed');
        owner.playback.seek(config.durationMs * 0.5);
        const prepared = owner.resources.stats();
        peakBytes = Math.max(peakBytes, prepared.peakBytes);
        // Repeated identical sizes must retain the same target/renderer allocation.
        for (let repeat = 0; repeat < 5; repeat++)
          owner.playback.resize(config.width, config.height, config.dpr);
        const resized = owner.resources.stats();
        owner.playback.cancel();
        const final = owner.resources.stats();
        if (final.live || final.bytes || final.errors || final.created !== final.disposed)
          throw new Error('Owned resource leak');
        if (resized.created !== prepared.created)
          throw new Error('Unchanged resize reallocated targets');
      } finally {
        owner.dispose();
      }
    }
    return { cycles, peakBytes, canvases: document.querySelectorAll('canvas').length };
  },
  cpu(count: number, repeats = 30) {
    const geometryMs: number[] = [],
      simulationMs: number[] = [];
    let checksum = 0;
    for (let run = 0; run < repeats; run++) {
      const random = seededRandom(159),
        start = performance.now();
      const fracture = buildVoronoiFracture(count, 16 / 9, [0.5, 0.5], 0.02, random);
      geometryMs.push(performance.now() - start);
      const simulation = new ShatterSimulation(
        fracture.shards,
        16 / 9,
        [0.5, 0.5],
        0.9,
        0.95,
        'impulse',
        random,
      );
      const before = performance.now();
      for (let frame = 0; frame < 90; frame++) simulation.evaluate(frame / 90, 1500, 'in-place');
      simulationMs.push(performance.now() - before);
      for (const value of fracture.positions) checksum += value;
      for (const value of simulation.texels) checksum += value;
    }
    return { count, repeats, geometryMs, simulationMs, checksum };
  },
};
declare global {
  interface Window {
    portalFxBenchmark: typeof api;
  }
}
window.portalFxBenchmark = api;
