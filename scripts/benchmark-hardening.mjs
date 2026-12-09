import { phaseArtifacts } from './evidence.mjs';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:4175/benchmark.html';
const OVERLAY_CAP_BYTES = 64 * 1024 * 1024;
let server, browser;

try {
  if (
    !(await fetch(url, { signal: AbortSignal.timeout(500) })
      .then((r) => r.ok)
      .catch(() => false))
  ) {
    server = spawn(
      process.execPath,
      [
        path.resolve('apps/playground/node_modules/vite/bin/vite.js'),
        'preview',
        '--host',
        '127.0.0.1',
        '--port',
        '4175',
        '--strictPort',
      ],
      { cwd: path.resolve('apps/playground'), stdio: 'ignore' },
    );
    let ready = false;
    for (let i = 0; i < 50; i++) {
      ready = await fetch(url, { signal: AbortSignal.timeout(500) })
        .then((r) => r.ok)
        .catch(() => false);
      if (ready) break;
      await pause(100);
    }
    if (!ready) throw new Error('Build the playground first');
  }

  browser = await chromium.launch({ channel: 'chromium' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url);

  // 1. Compare first-use vs warm across flagship effects inside strict 64 MiB overlay ceiling
  const firstVsWarm = [];
  for (const effectId of ['black-hole', 'dimensional-rift', 'reality-shatter']) {
    for (const [label, scenario] of [
      [
        '720p-low',
        {
          effectId,
          quality: 'low',
          width: 1280,
          height: 720,
          dpr: 1,
          durationMs: 600,
          bloom: false,
          limitBytes: OVERLAY_CAP_BYTES,
        },
      ],
      [
        '1080p-dpr2-high-under-64m',
        {
          effectId,
          quality: 'high',
          width: 1920,
          height: 1080,
          dpr: 2,
          durationMs: 600,
          bloom: true,
          limitBytes: OVERLAY_CAP_BYTES,
        },
      ],
    ]) {
      const first = await page.evaluate((cfg) => globalThis.portalFxBenchmark.run(cfg), scenario);
      const warmRuns = [];
      for (let w = 0; w < 3; w++) {
        warmRuns.push(
          await page.evaluate((cfg) => globalThis.portalFxBenchmark.run(cfg), scenario),
        );
      }
      const p = (arr) => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];
      if (first.metrics.resources.peakBytes > OVERLAY_CAP_BYTES) {
        throw new Error(`${effectId} (${label}) exceeded 64 MiB overlay limit`);
      }
      firstVsWarm.push({
        effectId,
        scenario: label,
        requestedQuality: scenario.quality,
        actualTier: first.renderer.tier,
        firstUse: {
          readyMs: Number(first.readyMs.toFixed(1)),
          compileMs: Number(first.compileMs.toFixed(1)),
          firstFrameMs: Number(first.metrics.firstFrameMs.toFixed(1)),
          p95Ms: Number(first.metrics.frameP95Ms.toFixed(1)),
          peakBytes: first.metrics.resources.peakBytes,
        },
        warmMedian: {
          readyMs: Number(p(warmRuns.map((r) => r.readyMs)).toFixed(1)),
          compileMs: Number(p(warmRuns.map((r) => r.compileMs)).toFixed(1)),
          firstFrameMs: Number(p(warmRuns.map((r) => r.metrics.firstFrameMs)).toFixed(1)),
          p95Ms: Number(p(warmRuns.map((r) => r.metrics.frameP95Ms)).toFixed(1)),
          peakBytes: Math.max(...warmRuns.map((r) => r.metrics.resources.peakBytes)),
        },
        liveAfter: first.metrics.resources.live,
      });
    }
  }

  // 2. 100-cycle multi-effect overlay review (34 + 33 + 33 = 100 cycles under 64 MiB cap)
  const cycles = [
    await page.evaluate((cfg) => globalThis.portalFxBenchmark.lifecycle(cfg, 34), {
      effectId: 'black-hole',
      quality: 'high',
      width: 1920,
      height: 1080,
      dpr: 2,
      durationMs: 600,
      bloom: true,
      limitBytes: OVERLAY_CAP_BYTES,
    }),
    await page.evaluate((cfg) => globalThis.portalFxBenchmark.lifecycle(cfg, 33), {
      effectId: 'dimensional-rift',
      quality: 'high',
      width: 1920,
      height: 1080,
      dpr: 2,
      durationMs: 600,
      bloom: true,
      limitBytes: OVERLAY_CAP_BYTES,
    }),
    await page.evaluate((cfg) => globalThis.portalFxBenchmark.lifecycle(cfg, 33), {
      effectId: 'reality-shatter',
      quality: 'high',
      width: 1920,
      height: 1080,
      dpr: 2,
      durationMs: 600,
      bloom: true,
      physicsMode: 'impulse',
      density: 220,
      limitBytes: OVERLAY_CAP_BYTES,
    }),
  ];

  const report = {
    browser: browser.version(),
    limitations:
      'Headless SwiftShader container environment (no physical GPU). Validates CPU wall timings, 64 MiB overlay ceiling tier adaptation, first-use vs warm caching, and zero-leak cleanup.',
    overlayCeilingBytes: OVERLAY_CAP_BYTES,
    firstVsWarm,
    hundredCycleReview: {
      totalCycles: cycles.reduce((sum, entry) => sum + entry.cycles, 0),
      maxPeakBytes: Math.max(...cycles.map((entry) => entry.peakBytes)),
      remainingCanvases: cycles.reduce((sum, entry) => sum + entry.canvases, 0),
    },
  };

  await mkdir(phaseArtifacts, { recursive: true });
  await writeFile(
    path.join(phaseArtifacts, 'hardening-benchmark.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
