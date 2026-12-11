import { expect, test, type BrowserContext, type Worker } from '@playwright/test';
import {
  launchExtension,
  native,
  nativeFocus,
  nativeKeys,
  type ExtensionHarness,
} from './support/extension';

let context: BrowserContext;
let worker: Worker;
let optionsUrl: string;
let diagnostics: ExtensionHarness['diagnostics'];
let grantArrival: ExtensionHarness['grantArrival'];

test.beforeEach(async () => {
  ({ context, worker, optionsUrl, diagnostics, grantArrival } = await launchExtension());
});
test.afterEach(async () => {
  await context?.close();
});

test('production extension loads with least privilege and recovers corrupt preferences', async () => {
  const permissions = await worker.evaluate(() => chrome.permissions.getAll());
  expect(permissions.origins).toEqual([]);
  expect(permissions.permissions?.sort()).toEqual(['activeTab', 'scripting', 'storage']);
  expect(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual([]);
  await worker.evaluate(() =>
    chrome.storage.local.set({ preferences: { schemaVersion: 999, enabled: 'wrong' } }),
  );
  const page = await context.newPage();
  await page.goto(optionsUrl);
  await expect(page.locator('#enabled')).toBeEnabled();
  await expect(page.locator('#enabled')).not.toBeChecked();
  await page.locator('#enabled').check();
  await expect
    .poll(() =>
      worker.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences),
    )
    .toMatchObject({
      schemaVersion: 4,
      enabled: true,
      arrivalOrigins: [],
      captureEnabled: true,
      sound: { enabled: false },
    });
  expect(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual([]);
});

test('ordinary native links, SPA routes and POST forms remain unchanged', async () => {
  const page = await context.newPage();
  await page.goto('http://localhost:4173');
  await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
  await page.locator('#spa').click();
  await expect(page).toHaveURL('http://localhost:4173/spa-route');
  await expect(page.locator('h1')).toHaveText('SPA route preserved');
  await page.locator('input').fill('synthetic form state');
  await page.getByRole('button', { name: 'Submit POST' }).click();
  await expect(page).toHaveURL('http://localhost:4173/submit');
  await expect(page.locator('h1')).toContainText('Viewport alignment');
  await page.locator('#ordinary').click();
  await expect(page).toHaveURL('http://localhost:4174/destination');
  expect(await worker.evaluate(() => chrome.storage.session.get(null))).toEqual({});
});

test.describe('native Chromium UI (Linux X11 + xdotool)', () => {
  test.skip(
    !native,
    'Run PORTALFX_NATIVE_UI=1 pnpm test:e2e with DISPLAY and xdotool; no mocked activeTab grants.',
  );

  test('real shortcut grants activeTab, captures pixels, renders and releases resources', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    const result = await diagnostics();
    expect(result.outcome).toBe('completed');
    expect(result.capture).toBe('snapshot');
    expect(result.decodeMs).toBeGreaterThan(0);
    console.log('Native screenshot metrics (development machine):', JSON.stringify(result));
    const stored = await worker.evaluate(async () => ({
      local: await chrome.storage.local.get(null),
      session: await chrome.storage.session.get(null),
    }));
    expect(JSON.stringify(stored)).not.toContain('data:image');
    expect(JSON.stringify(stored)).not.toContain('localhost');
    expect(page.url()).toBe('http://localhost:4173/');
  });

  test('Escape cancels an in-place shortcut effect immediately', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await expect(page).toHaveURL('http://localhost:4173/');
    expect((await diagnostics()).outcome).toBe('cancelled');
  });

  test('sensitive pages, focused inputs and reduced motion skip rendering and capture', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173/login');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(300);
    expect(await diagnostics()).toMatchObject({ outcome: 'unsupported' });
    await page.bringToFront();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await page.locator('input').focus();
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(300);
    expect((await diagnostics()).outcome).toBe('skipped');
    await page.bringToFront();
    await page.locator('h1').click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(300);
    expect((await diagnostics()).outcome).toBe('skipped');
    expect(await worker.evaluate(() => chrome.storage.session.get(null))).toEqual({});
  });

  test('optional arrival grants are separate from capture and revocation unregisters the script', async () => {
    const options = await context.newPage();
    await grantArrival(options, 'http://localhost:4174');
    const registered = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
    expect(registered).toHaveLength(1);
    expect(registered[0]?.matches).toEqual(['http://localhost:4174/*']);
    const page = await context.newPage();
    await page.goto('http://localhost:4174/destination');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await worker.evaluate(() => chrome.storage.session.get('captureLease'))).toEqual({});
    await options.bringToFront();
    await options.getByRole('button', { name: 'Remove access' }).click();
    await expect
      .poll(() => worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()))
      .toEqual([]);
    await expect
      .poll(async () => (await worker.evaluate(() => chrome.permissions.getAll())).origins ?? [])
      .toEqual([]);
    await page.bringToFront();
    await page.reload();
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
  });

  test('switching tabs during an artificially delayed real capture discards the image', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await worker.evaluate(() => {
      const capture = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
      // The real API still runs. Only delivery is delayed to exercise its race window.
      Object.defineProperty(chrome.tabs, 'captureVisibleTab', {
        value: async (windowId: number, options: { format: 'png' }) => {
          const pixels = await capture(windowId, options);
          await new Promise((resolve) => setTimeout(resolve, 400));
          return pixels;
        },
      });
    });
    nativeKeys('ctrl+shift+y');
    await expect
      .poll(() =>
        worker.evaluate(async () => {
          const lease: unknown = (await chrome.storage.session.get('captureLease')).captureLease;
          return lease &&
            typeof lease === 'object' &&
            'until' in lease &&
            typeof lease.until === 'number'
            ? lease.until
            : 0;
        }),
      )
      .toBeGreaterThan(0);
    const other = await context.newPage();
    await other.goto('http://localhost:4174');
    await page.waitForTimeout(650);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await expect(other.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await diagnostics()).toMatchObject({ outcome: 'cancelled', capture: 'none' });
    expect(page.url()).toBe('http://localhost:4173/');
  });
});
