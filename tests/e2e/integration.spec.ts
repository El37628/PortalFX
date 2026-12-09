import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page, type Worker } from '@playwright/test';
import {
  launchExtension,
  native,
  nativeFocus,
  nativeKeys,
  type ExtensionHarness,
} from './support/extension';
import { phaseArtifacts } from './support/evidence';
import { defaults } from '@portalfx/contracts';

interface Counters {
  captures: number;
  files: string[];
  delay: number;
  rendererDelay: number;
}
async function instrument(worker: Worker) {
  await worker.evaluate(() => {
    const state = { captures: 0, files: [] as string[], delay: 0, rendererDelay: 0 };
    Object.defineProperty(globalThis, 'phase4Counters', { value: state });
    const capture = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
    Object.defineProperty(chrome.tabs, 'captureVisibleTab', {
      configurable: true,
      value: async (windowId: number, options: { format: 'png' }) => {
        state.captures++;
        const pixels = await capture(windowId, options);
        if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay));
        return pixels;
      },
    });
    const execute = chrome.scripting.executeScript.bind(chrome.scripting);
    Object.defineProperty(chrome.scripting, 'executeScript', {
      configurable: true,
      value: async (injection: chrome.scripting.ScriptInjection<unknown[], unknown>) => {
        state.files.push(...(injection.files ?? []));
        if (injection.files?.includes('content-scripts/overlay.js') && state.rendererDelay)
          await new Promise((resolve) => setTimeout(resolve, state.rendererDelay));
        return execute(injection);
      },
    });
  });
}
async function counters(worker: Worker): Promise<Counters> {
  return worker.evaluate(
    () => (globalThis as typeof globalThis & { phase4Counters: Counters }).phase4Counters,
  );
}
async function changeDelays(worker: Worker, delay: number, rendererDelay = 0) {
  await worker.evaluate(
    ({ delay, rendererDelay }) => {
      const state = (globalThis as typeof globalThis & { phase4Counters: Counters }).phase4Counters;
      state.delay = delay;
      state.rendererDelay = rendererDelay;
    },
    { delay, rendererDelay },
  );
}
async function observeMounts(page: Page) {
  await page.addInitScript(() => {
    const state = { mounts: 0, token: String(Math.random()), restored: false };
    Object.defineProperty(window, 'phase4Page', { value: state });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.hasAttribute('data-portalfx-overlay'))
            state.mounts++;
    }).observe(document, { childList: true, subtree: true });
    window.addEventListener('pageshow', (event) => {
      state.restored = event.persisted;
    });
  });
}
async function mounts(page: Page) {
  return page.evaluate(
    () => (window as typeof window & { phase4Page: { mounts: number } }).phase4Page.mounts,
  );
}
async function activeId(worker: Worker) {
  return worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]!.id!,
  );
}
async function capturing(worker: Worker) {
  await expect
    .poll(
      async () => {
        const lease = await worker.evaluate(
          async () =>
            (await chrome.storage.session.get('captureLease')).captureLease as
              { until: number } | undefined,
        );
        return lease?.until ?? 0;
      },
      {
        // The burst case delays delivery by only 50ms. Default 100ms polling can
        // miss its real lease entirely; require the same active lease at a cadence
        // shorter than that window. No input or uncertain navigation is retried.
        intervals: [10, 20, 25, 50],
      },
    )
    .toBeGreaterThan(0);
}

test('Chrome denies capture without an actual invocation grant', async () => {
  const { context, worker } = await launchExtension();
  try {
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    const result = await worker.evaluate(async () => {
      try {
        await chrome.tabs.captureVisibleTab(
          (await chrome.tabs.query({ active: true }))[0]!.windowId,
          { format: 'png' },
        );
        return 'unexpected success';
      } catch (error) {
        return String(error);
      }
    });
    expect(result).toMatch(/activeTab|all_urls|permission|access/i);
    expect((await worker.evaluate(() => chrome.permissions.getAll())).origins).toEqual([]);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('Studio exclusions persist without requesting host access', async () => {
  const { context, worker, optionsUrl } = await launchExtension();
  try {
    const page = await context.newPage();
    await page.goto(optionsUrl);
    await expect(page.locator('#enabled')).toBeEnabled();
    await page.getByLabel('Origin to skip', { exact: true }).fill('http://localhost:4173');
    await page.getByRole('button', { name: 'Skip this site', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Excluded origins' })).toContainText(
      'http://localhost:4173',
    );
    await page.reload();
    await expect(page.getByRole('list', { name: 'Excluded origins' })).toContainText(
      'http://localhost:4173',
    );
    expect((await worker.evaluate(() => chrome.permissions.getAll())).origins).toEqual([]);
    await page.getByRole('button', { name: 'Stop skipping' }).click();
    await expect(page.getByRole('list', { name: 'Excluded origins' })).toBeEmpty();
  } finally {
    await context.close();
  }
});

test.describe('production native browser integration', () => {
  test.skip(!native, 'Real Chrome shortcut/menu/permission grants require the native phase pass.');
  let harness: ExtensionHarness;
  test.beforeEach(async () => {
    harness = await launchExtension({ bfcache: true });
    await instrument(harness.worker);
  });
  test.afterEach(async () => {
    await harness?.context.close();
  });

  test('a Chrome-assigned action shortcut opens the actual popup and Play captures the source', async () => {
    const { context, worker, diagnostics, optionsUrl } = harness;
    const popupObserver = await context.newPage();
    await popupObserver.goto(optionsUrl);
    const shortcuts = await context.newPage();
    await shortcuts.goto('chrome://extensions/shortcuts');
    await shortcuts.getByRole('button', { name: /Edit shortcut Activate the extension/ }).click();
    await shortcuts
      .getByRole('textbox', { name: /Shortcut Activate the extension/ })
      .press('Control+Shift+L');
    await expect
      .poll(() =>
        worker.evaluate(
          async () =>
            (await chrome.commands.getAll()).find((command) => command.name === '_execute_action')
              ?.shortcut,
        ),
      )
      .toBe('Ctrl+Shift+L');
    await shortcuts.close();
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+l');
    await expect
      .poll(() =>
        worker.evaluate(
          async () =>
            (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.POPUP] }))
              .length,
        ),
      )
      .toBe(1);
    // Chrome registers a popup context before React has received its status.
    // Wait for the real popup's ready, focused control before native Enter.
    await expect
      .poll(() =>
        popupObserver.evaluate(() => {
          const popup = chrome.extension.getViews({ type: 'popup' })[0];
          const button = popup?.document.activeElement;
          return (
            button?.tagName === 'BUTTON' &&
            button.textContent?.trim() === 'Play on this page' &&
            !button.hasAttribute('disabled')
          );
        }),
      )
      .toBe(true);
    nativeKeys('Return');
    await expect
      .poll(() => popupObserver.evaluate(() => chrome.extension.getViews({ type: 'popup' }).length))
      .toBe(0);
    try {
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    } catch (error) {
      console.log(
        'Native popup failure:',
        await counters(worker),
        await popupObserver.evaluate(() =>
          chrome.extension.getViews({ type: 'popup' }).map((popup) => ({
            text: popup.document.body.textContent,
            focus: popup.document.activeElement?.textContent,
          })),
        ),
        await diagnostics(),
      );
      throw error;
    }
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await diagnostics()).toMatchObject({ outcome: 'completed', capture: 'snapshot' });
    expect((await counters(worker)).captures).toBe(1);
  });

  test('sensitive and unsupported fixtures never load the renderer or capture pixels', async () => {
    const { context, worker } = harness;
    const page = await context.newPage();
    for (const route of [
      '/sensitive-form',
      '/card-form',
      '/otp-form',
      '/upload-form',
      '/embedded-pdf',
      '/dialog',
      '/login',
      '/checkout',
    ]) {
      await page.goto(`http://localhost:4173${route}`);
      await nativeFocus(page);
      nativeKeys('ctrl+shift+y');
      await page.waitForTimeout(180);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    }
    await page.goto('chrome://settings');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(200);
    const state = await counters(worker);
    expect(state.captures).toBe(0);
    expect(state.files).not.toContain('content-scripts/overlay.js');
  });

  for (const reason of ['Escape', 'resize', 'scroll', 'IME', 'input focus', 'reduced motion']) {
    test(`${reason} during a delayed real capture prevents late playback`, async () => {
      const { context, worker, diagnostics } = harness;
      const page = await context.newPage();
      await page.goto('http://localhost:4173');
      await nativeFocus(page);
      await changeDelays(worker, 400);
      nativeKeys('ctrl+shift+y');
      await capturing(worker);
      if (reason === 'Escape') await page.keyboard.press('Escape');
      else if (reason === 'resize') await page.setViewportSize({ width: 1100, height: 700 });
      else if (reason === 'scroll') await page.evaluate(() => scrollTo(0, 60));
      else if (reason === 'IME')
        await page.locator('body').dispatchEvent('compositionstart'); // Explicit lifecycle event injection.
      else if (reason === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
      else await page.locator('input').focus();
      await page.waitForTimeout(700);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
      expect(await diagnostics()).toMatchObject({ outcome: 'cancelled', capture: 'none' });
      expect((await counters(worker)).files).not.toContain('content-scripts/overlay.js');
    });
  }

  for (const reason of ['navigation', 'tab closure']) {
    test(`source ${reason} during capture discards the captured result`, async () => {
      const { context, worker } = harness;
      const other = await context.newPage();
      await other.goto('http://localhost:4174');
      const page = await context.newPage();
      await page.goto('http://localhost:4173');
      await nativeFocus(page);
      await changeDelays(worker, 400);
      nativeKeys('ctrl+shift+y');
      await capturing(worker);
      if (reason === 'navigation') await page.goto('http://localhost:4174/changed-source');
      else await page.close();
      await other.waitForTimeout(700);
      expect((await counters(worker)).files).not.toContain('content-scripts/overlay.js');
      await expect(other.locator('[data-portalfx-overlay]')).toHaveCount(0);
      expect(
        JSON.stringify(await worker.evaluate(() => chrome.storage.session.get(null))),
      ).not.toContain('data:image');
    });
  }
  test('entering fullscreen during capture cancels the effect', async () => {
    const { context, worker } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await page.locator('#fullscreen').scrollIntoViewIfNeeded();
    await nativeFocus(page);
    await changeDelays(worker, 400);
    nativeKeys('ctrl+shift+y');
    await capturing(worker);
    await page.locator('#fullscreen').click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await page.waitForTimeout(700);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect((await counters(worker)).files).not.toContain('content-scripts/overlay.js');
  });
  test('a modal opened during playback cancels without changing native content', async () => {
    const { context } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await page.evaluate(() => {
      const dialog = document.createElement('dialog');
      dialog.textContent = 'Synthetic native modal';
      document.body.append(dialog);
      dialog.showModal();
    });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toContainText('Synthetic native modal');
    expect(page.url()).toBe('http://localhost:4173/');
  });
  test('burst invocation captures once and an unrelated background navigation does not cancel it', async () => {
    const { context, worker, diagnostics } = harness;
    const other = await context.newPage();
    await other.goto('http://localhost:4174');
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await changeDelays(worker, 50);
    nativeKeys('ctrl+shift+y');
    await capturing(worker);
    nativeKeys('ctrl+shift+y');
    await other.goto('http://localhost:4174/background-route');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await diagnostics()).toMatchObject({ outcome: 'completed', capture: 'snapshot' });
    expect((await counters(worker)).captures).toBe(1);
  });
  test('opening an existing popover cancels playback while preserving the popover', async () => {
    const { context } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await page.evaluate(() => {
      const popover = document.createElement('div');
      popover.id = 'native-popover';
      popover.popover = 'auto';
      popover.role = 'dialog';
      popover.textContent = 'Synthetic native popover';
      document.body.append(popover);
    });
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await page.locator('#native-popover').evaluate((popover) => {
      if (!(popover instanceof HTMLElement)) throw new Error('Missing native popover');
      popover.showPopover();
    });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toContainText('Synthetic native popover');
  });
  test('Escape during a context-menu capture cancels the link before commit', async () => {
    const { context, worker, navigateWithMenu, diagnostics } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await changeDelays(worker, 400);
    await navigateWithMenu(page);
    await capturing(worker);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(750);
    expect(page.url()).toBe('http://localhost:4173/');
    expect(await diagnostics()).toMatchObject({ outcome: 'cancelled', capture: 'none' });
    expect((await counters(worker)).files).not.toContain('content-scripts/overlay.js');
  });
  test('a preference change cancels an in-flight capture before rendering', async () => {
    const { context, worker, diagnostics } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await changeDelays(worker, 400);
    nativeKeys('ctrl+shift+y');
    await capturing(worker);
    await worker.evaluate(async (fallback) => {
      const { preferences } = await chrome.storage.local.get('preferences');
      await chrome.storage.local.set({
        preferences: {
          ...fallback,
          ...(preferences && typeof preferences === 'object' ? preferences : {}),
          enabled: false,
        },
      });
    }, defaults);
    await page.waitForTimeout(700);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(await diagnostics()).toMatchObject({ outcome: 'cancelled', capture: 'none' });
  });

  test('late renderer injection and stale session messages cannot mount an overlay', async () => {
    const { context, worker } = harness;
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await changeDelays(worker, 0, 450);
    nativeKeys('ctrl+shift+y');
    await expect
      .poll(async () => (await counters(worker)).files.includes('content-scripts/overlay.js'))
      .toBe(true);
    await page.waitForTimeout(850);
    expect(await mounts(page)).toBe(0);
    const tabId = await activeId(worker);
    const response = await worker.evaluate(async (tabId) => {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => undefined,
      });
      const sessionId = crypto.randomUUID();
      await chrome.tabs.sendMessage(
        tabId,
        { v: 1, type: 'cancel', sessionId },
        { documentId: frame!.documentId! },
      );
      const stale = await chrome.tabs.sendMessage(
        tabId,
        {
          v: 1,
          type: 'play',
          sessionId,
          expiresAt: Date.now() + 500,
          prepareExpiresAt: Date.now() + 500,
          stage: 'in-place',
        },
        { documentId: frame!.documentId! },
      );
      const probe = await chrome.tabs.sendMessage(
        tabId,
        { v: 1, type: 'probe', sessionId },
        { documentId: frame!.documentId! },
      );
      return { stale, probe };
    }, tabId);
    expect(response).toMatchObject({ stale: { outcome: 'cancelled' }, probe: { ok: false } });
    expect(await mounts(page)).toBe(0);
  });

  test('excluded source origins skip before injection and capture', async () => {
    const { context, worker, optionsUrl } = harness;
    const settings = await context.newPage();
    await settings.goto(optionsUrl);
    await expect(settings.locator('#enabled')).toBeEnabled();
    await settings.getByLabel('Origin to skip', { exact: true }).fill('http://localhost:4173');
    await settings.getByRole('button', { name: 'Skip this site', exact: true }).click();
    await expect(settings.getByRole('list', { name: 'Excluded origins' })).toContainText(
      'http://localhost:4173',
    );
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    nativeKeys('ctrl+shift+y');
    await page.waitForTimeout(350);
    const state = await counters(worker);
    expect(state.captures).toBe(0);
    expect(state.files).toEqual([]);
  });
  test('a corrupt persisted capture lease skips the API and uses a bounded procedural fallback', async () => {
    const { context, worker, diagnostics } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await worker.evaluate(() =>
      chrome.storage.session.set({ captureLease: { lastAt: 'invalid', until: 'invalid' } }),
    );
    nativeKeys('ctrl+shift+y');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect((await counters(worker)).captures).toBe(0);
    expect(await diagnostics()).toMatchObject({ outcome: 'completed', capture: 'procedural' });
  });
  test('declining Chrome arrival permission leaves no origin grant or registration', async () => {
    const { context, worker, optionsUrl } = harness;
    const settings = await context.newPage();
    await settings.goto(optionsUrl);
    await nativeFocus(settings);
    await settings.getByLabel('Arrival origin', { exact: true }).fill('http://localhost:4174');
    await settings.getByRole('button', { name: 'Allow arrival', exact: true }).click();
    await settings.waitForTimeout(1100);
    nativeKeys('Escape');
    await expect(settings.locator('#status')).toContainText(/permission was declined/i);
    expect((await worker.evaluate(() => chrome.permissions.getAll())).origins).toEqual([]);
    expect(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual([]);
  });

  test('download, new-tab, shadow and child-frame menu targets leave native browsing untouched', async () => {
    const { context, worker, navigateWithMenu } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173/framed');
    for (const link of [
      page.locator('a[download]'),
      page.locator('a[target="_blank"]'),
      page.locator('#shadow a'),
      page.frameLocator('iframe').locator('#ordinary'),
    ]) {
      await navigateWithMenu(page, link);
      await page.waitForTimeout(850);
      expect(page.url()).toBe('http://localhost:4173/framed');
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    }
    expect((await counters(worker)).captures).toBe(0);
  });
  test('a real mouse context menu on a plain anchor requests navigation once', async () => {
    const { context, navigateWithMenu } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    let destinations = 0;
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.url() === 'http://localhost:4174/destination')
        destinations++;
    });
    await navigateWithMenu(page, '#ordinary', true);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect(destinations).toBe(1);
  });

  for (const fault of ['commit storage', 'ambiguous navigation']) {
    test(`${fault} failure never retries an explicit navigation`, async () => {
      const { context, worker, navigateWithMenu } = harness;
      const page = await context.newPage();
      await page.goto('http://localhost:4173');
      await worker.evaluate((fault) => {
        const root = globalThis as typeof globalThis & { phase4Navigations?: number };
        root.phase4Navigations = 0;
        const update = chrome.tabs.update.bind(chrome.tabs);
        Object.defineProperty(chrome.tabs, 'update', {
          value: async (tabId: number, changes: chrome.tabs.UpdateProperties) => {
            root.phase4Navigations!++;
            const result = await update(tabId, changes);
            if (fault === 'ambiguous navigation')
              throw new Error('Injected lost acknowledgement after real navigation');
            return result;
          },
        });
        if (fault === 'commit storage') {
          const set = chrome.storage.session.set.bind(chrome.storage.session);
          Object.defineProperty(chrome.storage.session, 'set', {
            value: async (items: Record<string, unknown>) => {
              if (Object.keys(items).some((key) => key.startsWith('commit:')))
                throw new Error('Injected commit write failure');
              return set(items);
            },
          });
        }
      }, fault);
      await navigateWithMenu(page);
      await page.waitForTimeout(850);
      if (fault === 'ambiguous navigation')
        await expect(page).toHaveURL('http://localhost:4174/destination');
      await page.waitForTimeout(850);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
      expect(
        await worker.evaluate(
          () => (globalThis as typeof globalThis & { phase4Navigations: number }).phase4Navigations,
        ),
      ).toBe(fault === 'commit storage' ? 0 : 1);
      if (fault === 'commit storage') expect(page.url()).toBe('http://localhost:4173/');
    });
  }
  test('a worker terminated after its commit marker never resumes an ambiguous navigation', async () => {
    const { context, worker, navigateWithMenu, optionsUrl } = harness;
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await worker.evaluate(() => {
      Object.defineProperty(chrome.tabs, 'update', { value: () => new Promise(() => undefined) }); // Inject a lost API response before any navigation.
    });
    const cdp = await context.browser()!.newBrowserCDPSession();
    const target = (await cdp.send('Target.getTargets')).targetInfos.find(
      (item) => item.type === 'service_worker' && item.url === worker.url(),
    );
    expect(target).toBeDefined();
    await navigateWithMenu(page);
    await expect
      .poll(() =>
        worker.evaluate(async () =>
          Object.keys(await chrome.storage.session.get(null)).some((key) =>
            key.startsWith('commit:'),
          ),
        ),
      )
      .toBe(true);
    await cdp.send('Target.closeTarget', { targetId: target!.targetId });
    await page.waitForTimeout(850);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    const settings = await context.newPage();
    await settings.goto(optionsUrl);
    await expect(settings.locator('#enabled')).toBeChecked();
    await page.waitForTimeout(300);
    expect(page.url()).toBe('http://localhost:4173/');
    await cdp.detach();
  });

  test('arrival is screenshot-free, once per document, and revocation removes registration', async () => {
    const { context, worker, grantArrival } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4174/destination');
    await expect.poll(() => mounts(page)).toBe(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await nativeFocus(page);
    const tabId = await activeId(worker);
    const [repeat] = await worker.evaluate(
      (tabId) =>
        chrome.scripting.executeScript({
          target: { tabId },
          func: () => chrome.runtime.sendMessage({ v: 1, type: 'arrival', createdAt: Date.now() }),
        }),
      tabId,
    );
    expect(repeat?.result).toEqual({ ok: false });
    expect(await mounts(page)).toBe(1);
    expect((await counters(worker)).captures).toBe(0);
    await worker.evaluate(() =>
      chrome.permissions.remove({ origins: ['http://localhost:4174/*'] }),
    );
    await expect
      .poll(() => worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()))
      .toEqual([]);
    await page.reload();
    await page.waitForTimeout(550);
    expect(await mounts(page)).toBe(0);
  });

  test('arrival skips a redirect that mismatches its handoff ticket', async () => {
    const { context, worker, grantArrival, navigateWithMenu } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4173');
    await navigateWithMenu(page, 'a[href="/redirect"]');
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await page.waitForTimeout(600);
    expect(await mounts(page)).toBe(0);
    const metadata = await worker.evaluate(() => chrome.storage.session.get(null));
    expect(Object.keys(metadata).some((key) => key.startsWith('arrivalTicket:'))).toBe(false);
    expect(JSON.stringify(metadata)).not.toContain('data:image');
  });

  test('a genuinely delayed DOM-ready event expires without an arrival render', async () => {
    const { context, worker, grantArrival } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4174/late-ready');
    await page.waitForTimeout(400);
    expect(await mounts(page)).toBe(0);
    expect((await counters(worker)).files).not.toContain('content-scripts/overlay.js');
    expect((await counters(worker)).captures).toBe(0);
  });
  test('a real slow destination expires its handoff ticket without a late reveal', async () => {
    const { context, worker, grantArrival, navigateWithMenu } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4173');
    await page.locator('#ordinary').evaluate((anchor) => {
      (anchor as HTMLAnchorElement).href = 'http://localhost:4174/slow-ticket';
    });
    await navigateWithMenu(page);
    await expect(page).toHaveURL('http://localhost:4174/slow-ticket', { timeout: 15000 });
    await page.waitForTimeout(600);
    expect(await mounts(page)).toBe(0);
    expect(
      Object.keys(await worker.evaluate(() => chrome.storage.session.get(null))).some((key) =>
        key.startsWith('arrivalTicket:'),
      ),
    ).toBe(false);
  });

  test('permission removal during renderer injection cancels an arriving document', async () => {
    const { context, worker, grantArrival } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    await changeDelays(worker, 0, 350);
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4174/destination');
    await expect
      .poll(async () => (await counters(worker)).files.includes('content-scripts/overlay.js'))
      .toBe(true);
    await worker.evaluate(() =>
      chrome.permissions.remove({ origins: ['http://localhost:4174/*'] }),
    );
    await page.waitForTimeout(700);
    expect(await mounts(page)).toBe(0);
    await expect
      .poll(() => worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()))
      .toEqual([]);
  });

  test('back/forward restores the document without replaying an old arrival', async () => {
    const { context, worker, grantArrival } = harness;
    const settings = await context.newPage();
    await grantArrival(settings, 'http://localhost:4174');
    const page = await context.newPage();
    await observeMounts(page);
    await page.goto('http://localhost:4174/destination');
    await expect.poll(() => mounts(page)).toBe(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    const initial = await page.evaluate(
      () => (window as typeof window & { phase4Page: { token: string } }).phase4Page.token,
    );
    await page.goto('http://localhost:4173');
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForTimeout(600);
    const restored = await page.evaluate(
      () =>
        (
          window as typeof window & {
            phase4Page: { token: string; mounts: number; restored: boolean };
          }
        ).phase4Page,
    );
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect(restored.mounts).toBe(restored.restored ? 1 : 0);
    if (restored.restored) expect(restored.token).toBe(initial);
    await mkdir(phaseArtifacts, { recursive: true });
    await writeFile(
      path.join(phaseArtifacts, 'history-restore.json'),
      JSON.stringify(
        {
          browser: context.browser()?.version(),
          bfcacheObserved: restored.restored,
          sameDocument: restored.token === initial,
          mountsAfterReturn: restored.mounts,
          captures: (await counters(worker)).captures,
        },
        null,
        2,
      ) + '\n',
    );
  });
});
