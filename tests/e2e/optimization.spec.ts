import { expect, test } from '@playwright/test';

test('cancellation during real shader readiness cannot allocate late post-processing resources', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('http://127.0.0.1:4175/benchmark.html');
  for (const effectId of [
    'black-hole',
    'dimensional-rift',
    'reality-shatter',
    'cyber-glitch',
    'ember-burn',
    'liquid-mercury',
  ] as const) {
    const result = await page.evaluate(
      (config) => window.portalFxBenchmark.cancelPreparing(config),
      {
        effectId,
        quality: 'medium' as const,
        width: 640,
        height: 360,
        dpr: 1,
        durationMs: 600,
        bloom: true,
      },
    );
    expect(result.calls).toBe(1);
    expect(result.metrics.state).toBe('cancelled');
    expect(result.metrics.resources).toMatchObject({ live: 0, bytes: 0, errors: 0 });
    expect(result.metrics.resources.created).toBe(result.metrics.resources.disposed);
    await expect(page.locator('canvas')).toHaveCount(0);
  }
});

test('all six effects prepare shader variants before playback and release owned resources', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto('http://127.0.0.1:4175/benchmark.html');
  for (const effectId of [
    'black-hole',
    'dimensional-rift',
    'reality-shatter',
    'cyber-glitch',
    'ember-burn',
    'liquid-mercury',
  ] as const) {
    const result = await page.evaluate((config) => window.portalFxBenchmark.run(config), {
      effectId,
      quality: 'medium' as const,
      width: 640,
      height: 360,
      dpr: 1,
      durationMs: 600,
      bloom: true,
    });
    expect(result.shaderLinksDuringPlayback).toBe(0);
    expect(result.renderer.compileReadyMs).toBeGreaterThanOrEqual(0);
    expect(result.metrics.resources).toMatchObject({ live: 0, bytes: 0, errors: 0 });
    expect(result.metrics.resources.created).toBe(result.metrics.resources.disposed);
    expect(result.renderer.width).toBe(640);
    expect(result.renderer.height).toBe(360);
  }
});

test('unchanged resize notifications keep targets; repeated cancellation leaves no context canvas', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('http://127.0.0.1:4175/benchmark.html');
  const result = await page.evaluate((config) => window.portalFxBenchmark.lifecycle(config, 10), {
    effectId: 'reality-shatter' as const,
    quality: 'medium' as const,
    width: 640,
    height: 360,
    dpr: 1,
    durationMs: 600,
    bloom: true,
  });
  expect(result.cycles).toBe(10);
  expect(result.canvases).toBe(0);
  expect(result.peakBytes).toBeLessThan(128 * 1024 * 1024);
});
