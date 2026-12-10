import { phaseArtifacts } from './support/evidence';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { expect, test } from '@playwright/test';
import { launchExtension, native, nativeFocus, nativeKeys } from './support/extension';

const enabled = native && process.env.PORTALFX_PHASE0_GATE === '1';
const artifactDirectory = path.resolve(phaseArtifacts);
test.skip(!enabled, 'Opt-in synthetic phase gate: PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1');

function compareFrames(
  reference: Pick<PNG, 'width' | 'height' | 'data'>,
  actual: Pick<PNG, 'width' | 'height' | 'data'>,
) {
  let totalError = 0,
    bad = 0,
    samples = 0;
  // Exclude browser scrollbars and compare normalized viewport positions. DPR caps
  // may downsample a high-resolution source without changing its screen alignment.
  for (let y = 16; y < reference.height - 32; y += 3) {
    for (let x = 16; x < reference.width - 48; x += 3) {
      const ax = Math.min(
        actual.width - 1,
        Math.floor(((x + 0.5) * actual.width) / reference.width),
      );
      const ay = Math.min(
        actual.height - 1,
        Math.floor(((y + 0.5) * actual.height) / reference.height),
      );
      let error = 0;
      for (let channel = 0; channel < 3; channel++) {
        error += Math.abs(
          reference.data[(y * reference.width + x) * 4 + channel]! -
            actual.data[(ay * actual.width + ax) * 4 + channel]!,
        );
      }
      totalError += error / 3;
      bad += Number(error / 3 > 30);
      samples++;
    }
  }
  return { meanChannelError: totalError / samples, changedFraction: bad / samples };
}

for (const dpr of [1, 2]) {
  for (const zoom of [1, 1.25, 2]) {
    test(`synthetic first frame aligns at DPR ${dpr}, zoom ${zoom * 100}%`, async () => {
      const harness = await launchExtension({
        deviceScaleFactor: dpr,
        viewport: { width: 1280, height: 720 },
      });
      const { context, worker } = harness;
      try {
        const page = await context.newPage();
        await page.goto('http://localhost:4173');
        await nativeFocus(page);
        await worker.evaluate(async (zoomFactor) => {
          const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
          if (tab?.id === undefined) throw new Error('No active fixture');
          await chrome.tabs.setZoom(tab.id, zoomFactor);
        }, zoom);
        nativeKeys('ctrl+shift+y'); // Obtain an actual activeTab grant first.
        await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
        await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
        await page.waitForTimeout(650);
        const source = await worker.evaluate(async () => {
          const root = globalThis as typeof globalThis & { phase0Reference?: string };
          const capture = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
          Object.defineProperty(chrome.tabs, 'captureVisibleTab', {
            value: async (windowId: number, options: { format: 'png' }) => {
              const pixels = await capture(windowId, options);
              root.phase0Reference = pixels; // Synthetic fixture only; never persisted in Chrome storage.
              return pixels;
            },
          });
          const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
          if (tab?.id === undefined) throw new Error('No fixture tab');
          return { tabId: tab.id };
        });
        await worker.evaluate(async ({ tabId }) => {
          await chrome.scripting.executeScript({
            target: { tabId, frameIds: [0] },
            func: () => {
              const root = globalThis as typeof globalThis & { phase0FirstFrame?: string };
              const draw = WebGL2RenderingContext.prototype.drawArrays;
              Object.defineProperty(WebGL2RenderingContext.prototype, 'drawArrays', {
                value: function (
                  this: WebGL2RenderingContext,
                  mode: number,
                  first: number,
                  count: number,
                ) {
                  draw.call(this, mode, first, count);
                  const canvas = this.canvas;
                  const shadow =
                    canvas instanceof HTMLCanvasElement ? canvas.getRootNode() : undefined;
                  if (
                    !root.phase0FirstFrame &&
                    canvas instanceof HTMLCanvasElement &&
                    shadow instanceof ShadowRoot &&
                    shadow.host instanceof HTMLElement &&
                    shadow.host.dataset.portalfxOverlay
                  ) {
                    root.phase0FirstFrame = canvas.toDataURL('image/png');
                  }
                },
              });
            },
          });
        }, source);
        nativeKeys('ctrl+shift+y');
        // Encoding an instrumented high-DPR frame can outlast a DOM polling
        // interval. Assert the actual draw evidence rather than overlay timing.
        await expect
          .poll(() =>
            worker.evaluate(async ({ tabId }) => {
              const [frame] = await chrome.scripting.executeScript({
                target: { tabId },
                func: () =>
                  Boolean(
                    (globalThis as typeof globalThis & { phase0FirstFrame?: string })
                      .phase0FirstFrame,
                  ),
              });
              return frame?.result === true;
            }, source),
          )
          .toBe(true);
        await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
        const evidence = await worker.evaluate(async ({ tabId }) => {
          const root = globalThis as typeof globalThis & { phase0Reference?: string };
          const [frame] = await chrome.scripting.executeScript({
            target: { tabId },
            func: () =>
              (globalThis as typeof globalThis & { phase0FirstFrame?: string }).phase0FirstFrame,
          });
          return { reference: root.phase0Reference, frame: frame?.result };
        }, source);
        if (!evidence.reference || typeof evidence.frame !== 'string')
          throw new Error('Missing actual first-frame evidence');
        const reference = Buffer.from(evidence.reference.split(',')[1]!, 'base64');
        const actual = Buffer.from(evidence.frame.split(',')[1]!, 'base64');
        const comparison = compareFrames(PNG.sync.read(reference), PNG.sync.read(actual));
        console.log('First-frame alignment:', JSON.stringify({ dpr, zoom, ...comparison }));
        await mkdir(artifactDirectory, { recursive: true });
        const stem = `dpr-${dpr}-zoom-${zoom * 100}`;
        await writeFile(path.join(artifactDirectory, `${stem}-first-frame.png`), actual);
        await writeFile(
          path.join(artifactDirectory, `${stem}-alignment.json`),
          JSON.stringify(
            { browser: context.browser()?.version(), dpr, zoom, ...comparison },
            null,
            2,
          ),
        );
        expect(comparison.meanChannelError).toBeLessThan(5);
        expect(comparison.changedFraction).toBeLessThan(0.05);
      } finally {
        await context.close();
      }
    });
  }
}

test('records a synthetic outgoing/navigation/approved-arrival handoff', async ({
  browserName,
}, info) => {
  expect(browserName).toBe('chromium');
  const harness = await launchExtension({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: info.outputPath('synthetic-video'), size: { width: 1280, height: 720 } },
  });
  const { context } = harness;
  const options = await context.newPage();
  let page;
  try {
    await harness.grantLeftClick(options, 'http://localhost:4173');
    await harness.grantArrival(options, 'http://localhost:4174');
    page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await page.waitForTimeout(400);
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await page.waitForTimeout(650);
  } finally {
    if (page?.video()) {
      const video = page.video()!;
      await page.close();
      await mkdir(artifactDirectory, { recursive: true });
      await video.saveAs(path.join(artifactDirectory, 'synthetic-handoff.webm'));
    }
    await context.close();
  }
});

test('capture faults, exhausted budget and WebGL context loss settle without a stuck overlay', async () => {
  const harness = await launchExtension();
  const { context, worker } = harness;
  try {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await worker.evaluate(() => {
      // Explicit fault injection, not a claim that Chrome denied this real gesture.
      Object.defineProperty(chrome.tabs, 'captureVisibleTab', {
        configurable: true,
        value: async () => {
          throw new Error('Injected capture denial');
        },
      });
    });
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(700);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await harness.diagnostics()).toMatchObject({
      capture: 'procedural',
      outcome: 'completed',
    });
    await page.bringToFront();
    await nativeFocus(page);
    await worker.evaluate(() =>
      chrome.storage.session.set({
        captureLease: { lastAt: Date.now(), until: Date.now() + 1000 },
      }),
    );
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await harness.diagnostics()).toMatchObject({
      capture: 'procedural',
      outcome: 'completed',
    });
    await page.bringToFront();
    await nativeFocus(page);
    await worker.evaluate(async () => {
      const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      if (tab?.id === undefined) throw new Error('No fixture');
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
            value: function (this: HTMLCanvasElement, type: string, attributes: unknown) {
              const value = Reflect.apply(getContext, this, [type, attributes]);
              if (type === 'webgl2' && value instanceof WebGL2RenderingContext)
                setTimeout(() => value.getExtension('WEBGL_lose_context')?.loseContext(), 40);
              return value;
            },
          });
        },
      });
    });
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(700);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await harness.diagnostics()).toMatchObject({ outcome: 'failed' });
    expect(page.url()).toBe('http://localhost:4173/');
  } finally {
    await context.close();
  }
});
