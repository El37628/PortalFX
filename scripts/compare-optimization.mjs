import { phaseArtifacts } from './evidence.mjs';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';

// Compare the preserved Phase 5 engine against the candidate using precisely
// the same benchmark page, dependencies, browser, source fixture and buffers.
const root = process.cwd();
const baselineArchive = path.resolve(
  'docs/phase-reports/artifacts/phase-6a/baseline-engine.tar.gz',
);
const temporary = await mkdtemp(path.join(os.tmpdir(), 'portalfx-6a-compare-'));
const ignored = new Set([
  'node_modules',
  '.git',
  '.wxt',
  '.output',
  'dist',
  'test-results',
  'playwright-report',
  'coverage',
  'artifacts',
]);
const servers = [];
let browser;
function command(args, cwd = temporary) {
  const result = spawnSync('pnpm', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0)
    throw new Error(`pnpm ${args.join(' ')} failed: ${result.stdout}\n${result.stderr}`);
}
async function serve(cwd, port) {
  const server = spawn(
    process.execPath,
    [
      path.join(cwd, 'apps/playground/node_modules/vite/bin/vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
    ],
    { cwd: path.join(cwd, 'apps/playground'), stdio: 'ignore' },
  );
  servers.push(server);
  const url = `http://127.0.0.1:${port}/benchmark.html`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Benchmark server ${port} exited`);
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      return url;
    await pause(50);
  }
  throw new Error('Benchmark server startup deadline');
}
function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}
function comparePng(left, right) {
  const a = PNG.sync.read(Buffer.from(left.split(',')[1], 'base64'));
  const b = PNG.sync.read(Buffer.from(right.split(',')[1], 'base64'));
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  let total = 0,
    changed = 0,
    max = 0;
  for (let offset = 0; offset < a.data.length; offset++) {
    const difference = Math.abs(a.data[offset] - b.data[offset]);
    total += difference;
    max = Math.max(max, difference);
    changed += Number(difference > 2);
  }
  return {
    width: a.width,
    height: a.height,
    meanChannelError: total / a.data.length,
    changedFraction: changed / a.data.length,
    maxChannelError: max,
  };
}
try {
  await mkdir(phaseArtifacts, { recursive: true });
  const archive = await readFile(baselineArchive);
  await cp(root, temporary, {
    recursive: true,
    filter: (file) =>
      !path
        .relative(root, file)
        .split(path.sep)
        .some((part) => ignored.has(part) || part.startsWith('.env')),
  });
  const extract = path.join(temporary, 'baseline-engine');
  await mkdir(extract);
  const untar = spawnSync('tar', ['-xzf', baselineArchive, '-C', extract]);
  assert.equal(untar.status, 0, 'Cannot read preserved baseline');
  for (const name of ['core', 'renderer', 'effects']) {
    await rm(path.join(temporary, 'packages', name), { recursive: true });
    await cp(path.join(extract, name), path.join(temporary, 'packages', name), { recursive: true });
  }
  command(['install', '--frozen-lockfile', '--offline']);
  command(['--filter', '@portalfx/playground', 'build']);
  const baselineUrl = await serve(temporary, 4186),
    candidateUrl = await serve(root, 4187);
  browser = await chromium.launch({ channel: 'chromium' });
  const baseline = await browser.newPage(),
    candidate = await browser.newPage();
  for (const [page, url] of [
    [baseline, baselineUrl],
    [candidate, candidateUrl],
  ]) {
    await page.goto(url);
    await page.waitForFunction(() => Boolean(globalThis.portalFxBenchmark));
  }
  const variants = { baseline: [], candidate: [] };
  const scenarios = [
    {
      effectId: 'black-hole',
      quality: 'low',
      width: 1280,
      height: 720,
      dpr: 1,
      durationMs: 600,
      bloom: false,
    },
    {
      effectId: 'black-hole',
      quality: 'medium',
      width: 1920,
      height: 1080,
      dpr: 1,
      durationMs: 600,
      bloom: true,
    },
    {
      effectId: 'dimensional-rift',
      quality: 'low',
      width: 1280,
      height: 720,
      dpr: 1,
      durationMs: 600,
      bloom: false,
    },
    {
      effectId: 'dimensional-rift',
      quality: 'medium',
      width: 1920,
      height: 1080,
      dpr: 1,
      durationMs: 600,
      bloom: true,
    },
    {
      effectId: 'reality-shatter',
      quality: 'medium',
      width: 1920,
      height: 1080,
      dpr: 1,
      durationMs: 600,
      bloom: true,
      physicsMode: 'impulse',
      density: 120,
    },
    {
      effectId: 'reality-shatter',
      quality: 'high',
      width: 1920,
      height: 1080,
      dpr: 2,
      durationMs: 600,
      bloom: true,
      physicsMode: 'impulse',
      density: 220,
    },
  ];
  const cpu = { baseline: [], candidate: [] };
  for (const [name, page] of [
    ['baseline', baseline],
    ['candidate', candidate],
  ])
    for (const count of [48, 220]) {
      const observation = await page.evaluate(
        (count) => globalThis.portalFxBenchmark.cpu(count),
        count,
      );
      cpu[name].push({
        ...observation,
        geometrySummary: summarize(observation.geometryMs.slice(1)),
        simulationSummary: summarize(observation.simulationMs.slice(1)),
      });
    }
  const visuals = [];
  for (const effectId of ['black-hole', 'dimensional-rift', 'reality-shatter']) {
    const config = {
      effectId,
      quality: 'medium',
      width: 640,
      height: 360,
      dpr: 1,
      durationMs: 1500,
      bloom: true,
    };
    for (const [stage, progress] of [
      ['in-place', 0],
      ['in-place', 0.25],
      ['in-place', 0.55],
      ['in-place', 1],
      ['outgoing', 0.6],
      ['arrival', 0.4],
    ]) {
      const request = { ...config, stage };
      const a = await baseline.evaluate(
        ({ config, progress }) => globalThis.portalFxBenchmark.frame(config, progress),
        { config: request, progress },
      );
      const b = await candidate.evaluate(
        ({ config, progress }) => globalThis.portalFxBenchmark.frame(config, progress),
        { config: request, progress },
      );
      const comparison = comparePng(a, b);
      visuals.push({ effectId, stage, progress, ...comparison });
      const stem = `${effectId}-${stage}-${progress}`;
      await writeFile(
        path.join(phaseArtifacts, `before-${stem}.png`),
        Buffer.from(a.split(',')[1], 'base64'),
      );
      await writeFile(
        path.join(phaseArtifacts, `after-${stem}.png`),
        Buffer.from(b.split(',')[1], 'base64'),
      );
      assert.ok(
        comparison.meanChannelError <= 1 && comparison.changedFraction <= 0.01,
        `Visual regression: ${effectId} ${stage} ${progress}: ${JSON.stringify(comparison)}`,
      );
    }
  }
  for (const config of scenarios)
    for (let repetition = 0; repetition < 2; repetition++) {
      // Alternate run order to limit first/last-run scheduling bias; runs never overlap.
      for (const [name, page] of repetition % 2
        ? [
            ['candidate', candidate],
            ['baseline', baseline],
          ]
        : [
            ['baseline', baseline],
            ['candidate', candidate],
          ]) {
        await page.setViewportSize({ width: config.width, height: config.height });
        const result = await page.evaluate(
          (config) => globalThis.portalFxBenchmark.run(config),
          config,
        );
        assert.equal(result.metrics.resources.live, 0);
        variants[name].push({ repetition, ...result });
        console.log(
          `${name}: ${config.effectId} ${config.quality} ${result.renderer.width}x${result.renderer.height} p95=${result.metrics.frameP95Ms.toFixed(1)}ms linksDuringPlayback=${result.shaderLinksDuringPlayback}`,
        );
      }
    }
  const cleanup = await candidate.evaluate(
    (config) => globalThis.portalFxBenchmark.lifecycle(config, 100),
    {
      effectId: 'reality-shatter',
      quality: 'medium',
      width: 640,
      height: 360,
      dpr: 1,
      durationMs: 600,
      bloom: true,
      physicsMode: 'impulse',
      density: 120,
    },
  );
  assert.equal(cleanup.canvases, 0);
  const report = {
    browser: browser.version(),
    node: process.version,
    platform: process.platform,
    baselineArchiveSha256: createHash('sha256').update(archive).digest('hex'),
    baselineDescription:
      'Preserved Phase 5 engine with candidate benchmark harness and unchanged dependencies',
    variants,
    cpu,
    visuals,
    cleanup,
    limitations:
      'Single-machine software/headless WebGL. Timing includes browser scheduling and preparation. Tracked bytes are estimates; candidate includes bloom depth omitted by baseline accounting. No physical-device certification. First/warm rows are per-context sequences and can share driver caches.',
  };
  await writeFile(
    path.join(phaseArtifacts, 'optimization-comparison.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    `Compared ${scenarios.length} scenarios, ${visuals.length} frames and ${cleanup.cycles} cleanup cycles.`,
  );
} finally {
  await browser?.close();
  servers.forEach((server) => server.kill('SIGTERM'));
  await rm(temporary, { recursive: true, force: true });
}
