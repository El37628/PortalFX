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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  await page.goto(url);
  const read = async () => JSON.parse(await page.getByTestId('engine-metrics').innerText());
  const wait = async (expected) => {
    for (let i = 0; i < 300; i++) {
      const state = await read();
      if (state?.state === expected) return state;
      if (state?.state === 'failed') throw new Error('Engine failed during benchmark');
      await pause(20);
    }
    throw new Error('Engine benchmark deadline');
  };
  await wait('paused');
  const effectSelect = page.getByLabel('Effect', { exact: true });
  if ((await effectSelect.count()) > 0 && (await effectSelect.inputValue()) !== 'texture-probe') {
    await effectSelect.selectOption('texture-probe');
    await wait('paused');
  }
  const renderer = await page.locator('canvas[data-engine-output]').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2');
    return { renderer: gl?.getParameter(gl.RENDERER), version: gl?.getParameter(gl.VERSION) };
  });
  const observations = [];
  for (const quality of ['low', 'medium', 'high']) {
    await page.getByLabel('Quality', { exact: true }).selectOption(quality);
    await wait('paused');
    for (let repetition = 0; repetition < 3; repetition++) {
      await page.getByRole('button', { name: 'Replay', exact: true }).click();
      const result = await wait('completed');
      observations.push({ requestedQuality: quality, repetition, ...result });
    }
  }
  const report = {
    scenario:
      'Bundled texture-probe animation with analytic instanced particles, 1500ms, optional bloom off',
    browser: browser.version(),
    node: process.version,
    platform: process.platform,
    viewport: { width: 1440, height: 1000, dpr: 1 },
    renderer,
    observations,
    limitations:
      'Development software/headless rendering only. Frame intervals include browser scheduling; tracked bytes exclude driver/internal allocations. No reference-hardware tier certification.',
  };
  await mkdir(phaseArtifacts, { recursive: true });
  await writeFile(
    `${phaseArtifacts}/runtime-benchmark.json`,
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    JSON.stringify(
      {
        browser: report.browser,
        observations: observations.map((o) => ({
          requested: o.requestedQuality,
          actual: o.renderer.tier,
          prepareMs: o.prepareMs,
          firstFrameMs: o.firstFrameMs,
          p50Ms: o.frameP50Ms,
          p95Ms: o.frameP95Ms,
          peakBytes: o.resources.peakBytes,
          liveAfter: o.resources.live,
        })),
        limitations: report.limitations,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
