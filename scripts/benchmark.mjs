import { phaseArtifacts } from './evidence.mjs';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:4175';
let server;
let browser;
try {
  const available = await fetch(url, { signal: AbortSignal.timeout(500) })
    .then((response) => response.ok)
    .catch(() => false);
  if (!available) {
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
    for (let attempt = 0; attempt < 50; attempt++) {
      ready = await fetch(url, { signal: AbortSignal.timeout(500) })
        .then((response) => response.ok)
        .catch(() => false);
      if (ready) break;
      await pause(100);
    }
    if (!ready) throw new Error('Build the playground before running its benchmark');
  }
  browser = await chromium.launch({ channel: 'chromium' });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
  });
  await page.goto(url);
  const effectSelect = page.getByLabel('Effect', { exact: true });
  if ((await effectSelect.count()) > 0 && (await effectSelect.inputValue()) !== 'texture-probe') {
    await effectSelect.selectOption('texture-probe');
  }
  const samples = [];
  for (let i = 0; i < 20; i++) {
    const theme = i % 2 === 0 ? 'light' : 'dark';
    await page.getByLabel('Theme', { exact: true }).selectOption(theme);
    const canvas = page.locator(`canvas[data-fixture-theme="${theme}"][data-first-frame-ms]`);
    await canvas.waitFor();
    samples.push(Number(await canvas.getAttribute('data-first-frame-ms')));
  }
  const subsequent = samples.slice(1).sort((a, b) => a - b);
  const report = {
    scenario:
      'paused shared texture-probe: source drawing, renderer, shader prepare and first render submission',
    limitations:
      'Headless development observation. CPU wall time, not GPU completion or animation frame rate; no hardware tier certification.',
    browser: browser.version(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    viewport: { width: 1280, height: 900, dpr: 1 },
    samplesMs: samples,
    firstMountMs: samples[0],
    subsequentP50Ms: subsequent[Math.floor(subsequent.length * 0.5)],
    subsequentP95Ms: subsequent[Math.ceil(subsequent.length * 0.95) - 1],
  };
  const directory = phaseArtifacts;
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, 'static-texture-benchmark.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
