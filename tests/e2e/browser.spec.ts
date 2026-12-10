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
let navigateWithMenu: ExtensionHarness['navigateWithMenu'];

test.beforeEach(async () => {
  ({ context, worker, optionsUrl, diagnostics, grantArrival, navigateWithMenu } =
    await launchExtension());
});
test.afterEach(async () => {
  await context?.close();
});

test('production extension loads with least privilege and recovers corrupt preferences', async () => {
  const permissions = await worker.evaluate(() => chrome.permissions.getAll());
  expect(permissions.origins).toEqual([]);
  expect(permissions.permissions?.sort()).toEqual([
    'activeTab',
    'contextMenus',
    'scripting',
    'storage',
  ]);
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

  test('real link context menu commits once across origins', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    let destinationRequests = 0;
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.url() === 'http://localhost:4174/destination')
        destinationRequests++;
    });
    await navigateWithMenu(page);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect(destinationRequests).toBe(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect((await diagnostics()).outcome).toBe('navigation-requested');
    const metadata = await worker.evaluate(() => chrome.storage.session.get(null));
    expect(Object.keys(metadata).filter((key) => key.startsWith('commit:'))).toHaveLength(1);
    expect(JSON.stringify(metadata)).not.toContain('data:image');
  });

  test('Escape cancels a context-menu link before commit', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await navigateWithMenu(page);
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
    await page.bringToFront();
    await page.reload();
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect((await worker.evaluate(() => chrome.permissions.getAll())).origins).toEqual([]);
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

  for (const fixture of ['redirect', 'slow', 'fail']) {
    test(`explicit ${fixture} destination is requested once and does not strand an overlay`, async () => {
      const page = await context.newPage();
      await page.goto('http://localhost:4173');
      await page.evaluate(() => {
        const events: unknown[] = [];
        Object.defineProperty(window, 'phase6NavigationEvents', { value: events });
        for (const type of ['blur', 'focus', 'scroll', 'resize', 'visibilitychange', 'focusin'])
          window.addEventListener(
            type,
            (event) =>
              events.push({
                type,
                at: performance.now(),
                focused: document.hasFocus(),
                hidden: document.hidden,
                target: event.target instanceof Element ? event.target.tagName : '',
                overlay: Boolean(document.querySelector('[data-portalfx-overlay]')),
              }),
            true,
          );
      });
      let requests = 0;
      page.on('request', (request) => {
        if (request.isNavigationRequest() && request.url() === `http://localhost:4173/${fixture}`)
          requests++;
      });
      await navigateWithMenu(page, `a[href="/${fixture}"]`);
      try {
        await expect(page).toHaveURL(
          fixture === 'redirect'
            ? 'http://localhost:4174/destination'
            : `http://localhost:4173/${fixture}`,
        );
      } catch (error) {
        // Synthetic fixture diagnostics only. Do not hide a skipped/stale
        // navigation behind retries or relax the browser session watchdog.
        console.log(
          'Explicit fixture navigation failure:',
          fixture,
          await page.evaluate(
            () =>
              (window as typeof window & { phase6NavigationEvents?: unknown[] })
                .phase6NavigationEvents,
          ),
          await diagnostics(),
        );
        throw error;
      }
      await page.waitForLoadState('domcontentloaded');
      expect(requests).toBe(1);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    });
  }

  test('terminating the worker during outgoing playback never replays navigation', async () => {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    const cdp = await context.browser()!.newBrowserCDPSession();
    const targets = await cdp.send('Target.getTargets');
    const target = targets.targetInfos.find(
      (item) => item.type === 'service_worker' && item.url === worker.url(),
    );
    expect(target).toBeDefined();
    await navigateWithMenu(page);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await cdp.send('Target.closeTarget', { targetId: target!.targetId });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await page.waitForTimeout(800);
    expect(page.url()).toBe('http://localhost:4173/');
    // Opening options starts a fresh worker; no stored session is resumed.
    const options = await context.newPage();
    await options.goto(optionsUrl);
    await expect(options.locator('#enabled')).toBeChecked();
    await page.waitForTimeout(300);
    expect(page.url()).toBe('http://localhost:4173/');
    await cdp.detach();
  });
});
