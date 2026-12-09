import { phaseArtifacts } from './evidence.mjs';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:4175';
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
  const observations = [];
  const viewports = [
    { name: '720p', width: 1280, height: 720 },
    { name: '1080p', width: 1920, height: 1080 },
  ];

  for (const vp of viewports) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });
    await page.goto(url);
    // Measure the requested render surface, not a gallery-sized canvas inside
    // two differently sized browser viewports. Controls stay clickable below it.
    await page.getByTestId('engine-viewport').evaluate((host, vp) => {
      Object.assign(host.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: `${vp.width}px`,
        height: `${vp.height}px`,
        maxWidth: 'none',
        pointerEvents: 'none',
        zIndex: '10',
      });
    }, vp);
    const read = async () => JSON.parse(await page.getByTestId('engine-metrics').innerText());
    const wait = async (expected) => {
      for (let i = 0; i < 400; i++) {
        const state = await read();
        if (state?.state === expected) return state;
        if (state?.state === 'failed') throw new Error('Engine failed during effect benchmark');
        await pause(20);
      }
      throw new Error(`Engine benchmark deadline waiting for ${expected}`);
    };
    await wait('paused');

    const renderer = await page.locator('canvas[data-engine-output]').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2');
      return { renderer: gl?.getParameter(gl.RENDERER), version: gl?.getParameter(gl.VERSION) };
    });

    await page.getByLabel('Duration (ms)').fill('600');
    await wait('paused');

    const cases = [
      { effectId: 'black-hole', physicsMode: undefined },
      { effectId: 'dimensional-rift', physicsMode: undefined },
      { effectId: 'reality-shatter', physicsMode: 'analytic' },
      { effectId: 'reality-shatter', physicsMode: 'impulse' },
    ];

    for (const c of cases) {
      const effectSelect = page.getByLabel('Effect', { exact: true });
      if ((await effectSelect.inputValue()) !== c.effectId) {
        await effectSelect.selectOption(c.effectId);
        await wait('paused');
      }
      if (c.physicsMode) {
        const solverSelect = page.getByLabel('Motion solver');
        if ((await solverSelect.inputValue()) !== c.physicsMode) {
          await solverSelect.selectOption(c.physicsMode);
          await wait('paused');
        }
      }
      for (const quality of ['low', 'medium', 'high']) {
        const qualitySelect = page.getByLabel('Quality', { exact: true });
        if ((await qualitySelect.inputValue()) !== quality) {
          await qualitySelect.selectOption(quality);
          await wait('paused');
        }
        for (let repetition = 0; repetition < 2; repetition++) {
          await page.getByRole('button', { name: 'Replay', exact: true }).click();
          const result = await wait('completed');
          observations.push({
            viewport: vp.name,
            effectId: c.effectId,
            physicsMode: c.physicsMode ?? 'n/a',
            requestedQuality: quality,
            repetition,
            actualTier: result.renderer.tier,
            bufferWidth: result.renderer.width,
            bufferHeight: result.renderer.height,
            prepareMs: result.prepareMs,
            compileMs: result.compileMs,
            compileReadyMs: result.renderer.compileReadyMs,
            firstFrameMs: result.firstFrameMs,
            frameP50Ms: result.frameP50Ms,
            frameP95Ms: result.frameP95Ms,
            drawCalls: result.renderer.drawCalls,
            postPasses: result.renderer.postPasses,
            peakBytes: result.resources.peakBytes,
            liveAfter: result.resources.live,
            renderer,
          });
        }
      }
    }
    await page.close();
  }

  const report = {
    scenario:
      'Flagship effects at requested 1280x720 and 1920x1080 CSS render surfaces, DPR 1, quality-capped buffers, 600ms in-place playback',
    browser: browser.version(),
    node: process.version,
    platform: process.platform,
    observations,
    limitations:
      'Headless Chromium development observation. Frame intervals include browser scheduling; tracked bytes exclude driver/internal allocations. Physical low-power and high-DPI hardware certification remains a later gate.',
  };

  await mkdir(phaseArtifacts, { recursive: true });
  await writeFile(
    `${phaseArtifacts}/effects-benchmark.json`,
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    JSON.stringify(
      {
        browser: report.browser,
        count: observations.length,
        summary: observations
          .filter((o) => o.repetition === 1)
          .map((o) => ({
            vp: o.viewport,
            effect: o.effectId,
            mode: o.physicsMode,
            tier: o.actualTier,
            compileMs: Number(o.compileMs.toFixed(2)),
            p50Ms: Number(o.frameP50Ms.toFixed(2)),
            p95Ms: Number(o.frameP95Ms.toFixed(2)),
            drawCalls: o.drawCalls,
            peakBytes: o.peakBytes,
            liveAfter: o.liveAfter,
          })),
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
