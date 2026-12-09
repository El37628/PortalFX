import { phaseArtifacts } from './support/evidence';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { withNativeBrowser } from './support/native-browser';
import { nativeFocus } from './support/extension';

interface Inspector {
  state: string;
  elapsedMs: number;
  frames: number;
  frameP95Ms: number;
  prepareMs: number;
  resources: { live: number; bytes: number; created: number; disposed: number; errors: number };
  renderer: { tier: string; postPasses: number; estimatedBytes: number };
}
async function metrics(page: Page): Promise<Inspector> {
  return JSON.parse(await page.getByTestId('engine-metrics').innerText()) as Inspector;
}
async function seek(page: Page, value: number) {
  await page.getByLabel('Timeline', { exact: true }).evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      String(value),
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await expect.poll(async () => (await metrics(page)).elapsedMs).toBe(value);
}
async function trackFrames(page: Page) {
  await page.addInitScript(() => {
    const request = requestAnimationFrame.bind(window),
      cancel = cancelAnimationFrame.bind(window),
      pending = new Set<number>();
    window.requestAnimationFrame = (callback) => {
      const id = request((time) => {
        pending.delete(id);
        callback(time);
      });
      pending.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      pending.delete(id);
      cancel(id);
    };
    Object.defineProperty(window, 'phase2PendingFrames', { get: () => pending.size });
  });
}
test.beforeEach(async ({ page }) => {
  await trackFrames(page);
  await page.goto('http://127.0.0.1:4175');
  await expect.poll(async () => (await metrics(page))?.state).toBe('paused');
  const effectSelect = page.getByLabel('Effect', { exact: true });
  if ((await effectSelect.count()) > 0 && (await effectSelect.inputValue()) !== 'texture-probe') {
    await effectSelect.selectOption('texture-probe');
    await expect.poll(async () => (await metrics(page))?.state).toBe('paused');
  }
});

test('deterministic pause/seek/replay and synthetic PNG export use the actual GPU-rendered frame', async ({
  page,
}) => {
  await expect(page.getByRole('status')).toContainText('Static render');
  const source = await page.getByTestId('engine-viewport').screenshot();
  await seek(page, 750);
  const first = await page.getByTestId('engine-viewport').screenshot();
  expect(first.equals(source)).toBe(false);
  await seek(page, 300);
  await seek(page, 750);
  const second = await page.getByTestId('engine-viewport').screenshot();
  expect(second.equals(first)).toBe(true);
  expect(
    await page.evaluate(
      () => (window as typeof window & { phase2PendingFrames: number }).phase2PendingFrames,
    ),
  ).toBe(0);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export synthetic frame' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('synthetic-159-750ms.png');
  const directory = phaseArtifacts;
  await mkdir(directory, { recursive: true });
  await download.saveAs(path.join(directory, 'synthetic-engine-frame.png'));
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).state).toBe('playing');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = await metrics(page);
  await page.waitForTimeout(100);
  expect((await metrics(page)).elapsedMs).toBe(paused.elapsedMs);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).resources.live).toBe(0);
});

test('medium bloom has bounded owned targets; hidden page releases resources and restarts only paused', async ({
  page,
}) => {
  await page.getByLabel('Quality', { exact: true }).selectOption('medium');
  await expect.poll(async () => (await metrics(page)).state).toBe('paused');
  await page.getByLabel('Selective bloom').check();
  await expect.poll(async () => (await metrics(page)).state).toBe('paused');
  await seek(page, 750);
  expect((await metrics(page)).renderer.postPasses).toBe(1);
  expect((await metrics(page)).resources.bytes).toBeLessThan(128 * 1024 * 1024);
  if (process.env.PORTALFX_NATIVE_UI === '1') {
    await withNativeBrowser(async (context) => {
      const preview = context.pages()[0] ?? (await context.newPage());
      await trackFrames(preview);
      await preview.goto('http://127.0.0.1:4175');
      await nativeFocus(preview);
      await expect.poll(async () => (await metrics(preview))?.state).toBe('paused');
      const other = await context.newPage();
      await other.goto('about:blank');
      await other.bringToFront();
      await expect.poll(() => preview.evaluate(() => document.visibilityState)).toBe('hidden');
      await expect(preview.locator('canvas[data-engine-output]')).toHaveCount(0);
      expect((await metrics(preview)).resources).toMatchObject({ live: 0, bytes: 0, errors: 0 });
      expect(
        await preview.evaluate(
          () => (window as typeof window & { phase2PendingFrames: number }).phase2PendingFrames,
        ),
      ).toBe(0);
      await preview.bringToFront();
      await expect.poll(() => preview.evaluate(() => document.visibilityState)).toBe('visible');
      await expect.poll(async () => (await metrics(preview))?.state).toBe('paused');
      await expect(preview.locator('canvas[data-engine-output]')).toHaveCount(1);
    });
  } else {
    test.info().annotations.push({
      type: 'coverage',
      description:
        'Actual hidden-tab disposal is checked in native mode; headless tabs can all remain visible.',
    });
  }
  await page.bringToFront();
  await expect.poll(async () => (await metrics(page)).state).toBe('paused');
  await page.getByLabel('Quality', { exact: true }).selectOption('low');
  await expect.poll(async () => (await metrics(page)).renderer.tier).toBe('low');
  await seek(page, 750);
  expect((await metrics(page)).renderer.postPasses).toBe(0);
});

test('actual WebGL context loss cancels playback and a fresh replay uses a fresh context', async ({
  page,
}) => {
  await page.locator('canvas[data-engine-output]').evaluate((canvas) => {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2');
    if (!gl) throw new Error('No WebGL 2 context');
    const extension = gl.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('Context-loss extension unavailable');
    extension.loseContext();
  });
  await expect.poll(async () => (await metrics(page)).state).toBe('failed');
  expect((await metrics(page)).resources.live).toBe(0);
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).state).toBe('playing');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).state).toBe('cancelled');
  expect((await metrics(page)).resources.live).toBe(0);
});

test('mute creates no audio context; opt-in uses real Web Audio from Play and closes it on cancellation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Original = AudioContext,
      contexts: AudioContext[] = [];
    Object.defineProperty(window, 'phase2AudioContexts', { value: contexts });
    window.AudioContext = new Proxy(Original, {
      construct(Target, args) {
        const context = Reflect.construct(Target, args) as AudioContext;
        contexts.push(context);
        return context;
      },
    });
  });
  await page.reload();
  await expect.poll(async () => (await metrics(page))?.state).toBe('paused');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).state).toBe('playing');
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { phase2AudioContexts: AudioContext[] }).phase2AudioContexts
          .length,
    ),
  ).toBe(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByLabel('Quiet local sound').check();
  await expect.poll(async () => (await metrics(page)).state).toBe('paused');
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { phase2AudioContexts: AudioContext[] }).phase2AudioContexts
          .length,
    ),
  ).toBe(0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await metrics(page)).state).toBe('playing');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { phase2AudioContexts: AudioContext[] }).phase2AudioContexts
            .length,
      ),
    )
    .toBe(1);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { phase2AudioContexts: AudioContext[] }).phase2AudioContexts[0]
            ?.state,
      ),
    )
    .toBe('closed');
});

test('100 real GPU prepare/cancel cycles leave no owned resources, canvases or RAFs', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.getByLabel('Duration (ms)').fill('400');
  await expect.poll(async () => (await metrics(page)).state).toBe('paused');
  let peakBytes = 0;
  for (let cycle = 0; cycle < 100; cycle++) {
    await page.getByRole('button', { name: 'Replay', exact: true }).click();
    await expect.poll(async () => (await metrics(page)).state).toBe('playing');
    peakBytes = Math.max(peakBytes, (await metrics(page)).resources.bytes);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect.poll(async () => (await metrics(page)).resources.live).toBe(0);
    const final = await metrics(page);
    expect(final.resources.bytes).toBe(0);
    expect(final.resources.created).toBe(final.resources.disposed);
    expect(final.resources.errors).toBe(0);
  }
  await expect(page.locator('canvas[data-engine-output]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as typeof window & { phase2PendingFrames: number }).phase2PendingFrames,
    ),
  ).toBe(0);
  const directory = phaseArtifacts;
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, '100-cycle-cleanup.json'),
    JSON.stringify(
      {
        cycles: 100,
        peakTrackedBytes: peakBytes,
        final: await metrics(page),
        limitations:
          'Owned-resource counters and actual canvas/RAF cleanup; not a driver heap or GPU memory readback.',
      },
      null,
      2,
    ) + '\n',
  );
});
