import { expect, test, type Page, type Worker } from '@playwright/test';
import { defaults } from '@portalfx/contracts';
import {
  launchExtension,
  native,
  nativeFocus,
  nativeKeys,
  openDetails,
  type ExtensionHarness,
} from './support/extension';

interface Observations {
  captures: number;
  plays: { stage: string; pixels: boolean }[];
  playMeta: {
    effectId?: string | undefined;
    stage: string;
    originUv?: [number, number] | undefined;
    direction?: (1 | -1) | undefined;
  }[];
  commits: number;
  delayReads: boolean;
  delayCommit: boolean;
  delayRenderer: boolean;
  updateQueryAtRouteBegin: boolean;
  queryReportedBeforeBegin: boolean;
  checks: number;
  overlayInjects: number;
}
async function instrument(worker: Worker) {
  await worker.evaluate(() => {
    const state: Observations = {
      captures: 0,
      plays: [],
      playMeta: [],
      commits: 0,
      delayReads: false,
      delayCommit: false,
      delayRenderer: false,
      updateQueryAtRouteBegin: false,
      queryReportedBeforeBegin: false,
      checks: 0,
      overlayInjects: 0,
    };
    Object.defineProperty(globalThis, 'leftClickEvidence', { value: state });
    const capture = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
    Object.defineProperty(chrome.tabs, 'captureVisibleTab', {
      value: (...args: Parameters<typeof capture>) => {
        state.captures++;
        return capture(...args);
      },
    });
    const send = chrome.tabs.sendMessage.bind(chrome.tabs);
    Object.defineProperty(chrome.tabs, 'sendMessage', {
      value: async (
        tabId: number,
        message: {
          type?: string;
          stage?: string;
          effectId?: string;
          pixels?: string;
          originUv?: [number, number];
          direction?: 1 | -1;
          routeHref?: string;
          routeChange?: boolean;
        },
        options?: chrome.tabs.MessageSendOptions,
      ) => {
        if (message.type === 'play') {
          state.plays.push({ stage: message.stage!, pixels: Boolean(message.pixels) });
          state.playMeta.push({
            effectId: message.effectId,
            stage: message.stage!,
            originUv: message.originUv,
            direction: message.direction,
          });
        }
        if (message.type === 'left-click-check') state.checks++;
        if (message.type === 'left-click-commit') {
          state.commits++;
          if (state.delayCommit) await new Promise((resolve) => setTimeout(resolve, 1100));
        }
        if (
          message.type === 'begin' &&
          (message.routeHref || message.routeChange) &&
          state.updateQueryAtRouteBegin
        ) {
          state.updateQueryAtRouteBegin = false;
          // Let the real Chrome URL update reach the worker before delivering
          // begin to the document. This reproduces the pre-render race.
          const updated = new Promise<boolean>((resolve) => {
            const finish = (reported: boolean) => {
              clearTimeout(timer);
              chrome.tabs.onUpdated.removeListener(listener);
              resolve(reported);
            };
            const listener: Parameters<typeof chrome.tabs.onUpdated.addListener>[0] = (
              id,
              change,
            ) => {
              if (id === tabId && change.url?.includes('restored-filter=1')) finish(true);
            };
            const timer = setTimeout(() => finish(false), 70);
            chrome.tabs.onUpdated.addListener(listener);
          });
          await chrome.scripting.executeScript({
            target: { tabId, documentIds: [options!.documentId!] },
            world: 'MAIN',
            func: () => {
              const url = new URL(location.href);
              url.searchParams.set('restored-filter', '1');
              history.replaceState(history.state, '', url);
            },
          });
          state.queryReportedBeforeBegin = await updated;
        }
        return send(tabId, message, options);
      },
    });
    const get = chrome.storage.local.get.bind(chrome.storage.local);
    Object.defineProperty(chrome.storage.local, 'get', {
      value: async (keys: string) => {
        if (state.delayReads) await new Promise((resolve) => setTimeout(resolve, 1500));
        return get(keys);
      },
    });
    const execute = chrome.scripting.executeScript.bind(chrome.scripting);
    Object.defineProperty(chrome.scripting, 'executeScript', {
      value: async (injection: chrome.scripting.ScriptInjection<unknown[], unknown>) => {
        if (injection.files?.includes('content-scripts/overlay.js')) {
          state.overlayInjects++;
          if (state.delayRenderer) await new Promise((resolve) => setTimeout(resolve, 1100));
        }
        return execute(injection);
      },
    });
  });
}
async function observations(worker: Worker) {
  return worker.evaluate(
    () => (globalThis as typeof globalThis & { leftClickEvidence: Observations }).leftClickEvidence,
  );
}
async function setFault(worker: Worker, fault: 'delayReads' | 'delayCommit' | 'delayRenderer') {
  await worker.evaluate((fault) => {
    (globalThis as typeof globalThis & { leftClickEvidence: Observations }).leftClickEvidence[
      fault
    ] = true;
  }, fault);
}
async function grant(h: ExtensionHarness, enabled = true) {
  const studio = await h.context.newPage();
  await studio.goto(h.optionsUrl);
  await expect(studio.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
  if (enabled) await studio.getByLabel('Enable left-click effects', { exact: true }).check();
  await expect(studio.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
  await openDetails(studio, 'left-click-origins-details');
  await nativeFocus(studio);
  await studio
    .getByRole('textbox', { name: 'Left-click origin', exact: true })
    .fill('http://localhost:4173');
  await studio.getByRole('button', { name: 'Allow left-click site', exact: true }).click();
  await studio.waitForTimeout(1100);
  nativeKeys('Tab', 'Return');
  await expect(
    studio.getByRole('status').filter({ hasText: 'Left-click site approved:' }),
  ).toBeVisible();
  return studio;
}
async function source(h: ExtensionHarness, path = '/') {
  const page = await h.context.newPage();
  await page.goto(`http://localhost:4173${path}`);
  await nativeFocus(page);
  // Await the isolated loader's real worker handshake, without synthesizing a click.
  await page.waitForTimeout(150);
  return page;
}
async function grantAllSites(h: ExtensionHarness) {
  const studio = await h.context.newPage();
  await studio.goto(h.optionsUrl);
  const toggle = studio.getByLabel('Enable left-click on all websites', { exact: true });
  await expect(toggle).toBeEnabled();
  await nativeFocus(studio);
  await toggle.click();
  await studio.waitForTimeout(1100);
  nativeKeys('Tab', 'Return');
  await expect(
    studio.getByRole('status').filter({
      hasText: 'Left-click & URL-path transitions active on all non-excluded websites.',
    }),
  ).toBeVisible();
}
function countNavigation(page: Page) {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      requests.push(request.url());
  });
  return requests;
}

test.describe('experimental left-click mode in real Chrome with native permission prompts', () => {
  test.skip(!native, 'Requires X11 and real Chrome host-permission approval; no mocked grants.');
  let h: ExtensionHarness;
  test.beforeEach(async () => {
    h = await launchExtension();
    await instrument(h.worker);
  });
  test.afterEach(async () => {
    await h.context.close();
  });

  for (const effect of [
    'black-hole',
    'dimensional-rift',
    'reality-shatter',
    'cyber-glitch',
    'ember-burn',
    'liquid-mercury',
  ] as const) {
    test(`${effect}: approved trusted left click runs a screenshot-free GPU outgoing effect and one GET`, async () => {
      await grant(h);
      await h.worker.evaluate((preferences) => chrome.storage.local.set({ preferences }), {
        ...defaults,
        leftClickEnabled: true,
        leftClickOrigins: ['http://localhost:4173'],
        defaultEffect: effect,
      });
      const page = await source(h);
      const requests = countNavigation(page);
      await page.locator('#ordinary').click({ noWaitAfter: true });
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
      await expect(page).toHaveURL('http://localhost:4174/destination');
      expect(requests).toEqual(['http://localhost:4174/destination']);
      const state = await observations(h.worker);
      expect(state.captures).toBe(0);
      expect(state.plays).toEqual([{ stage: 'outgoing', pixels: false }]);
      const result = await h.diagnostics();
      expect(result.capture).toBe('procedural');
      // The host is appended only after Playback.ready renders its first GPU frame.
      // A coordinator timeout can leave final timing metrics at zero even then.
      console.log('Automatic outgoing metrics:', effect, JSON.stringify(result));
      expect(
        JSON.stringify(await h.worker.evaluate(() => chrome.storage.session.get(null))),
      ).not.toContain('data:image');
    });
  }

  test('origin approval with switch off and switch on without an origin grant leave native navigation intact', async () => {
    await grant(h, false);
    const page = await source(h);
    await page.locator('#ordinary').click();
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await h.worker.evaluate((preferences) => chrome.storage.local.set({ preferences }), {
      ...defaults,
      leftClickEnabled: true,
    });
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    await page.locator('#ordinary').click();
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect((await observations(h.worker)).plays).toEqual([]);
    expect(await h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual(
      [],
    );
  });

  test('declining the actual site prompt adds no grant or loader', async () => {
    const studio = await h.context.newPage();
    await studio.goto(h.optionsUrl);
    await openDetails(studio, 'left-click-origins-details');
    await nativeFocus(studio);
    await studio
      .getByRole('textbox', { name: 'Left-click origin', exact: true })
      .fill('http://localhost:4173');
    await studio.getByRole('button', { name: 'Allow left-click site', exact: true }).click();
    await studio.waitForTimeout(1100);
    nativeKeys('Escape');
    await expect(
      studio.getByRole('status').filter({ hasText: 'Permission declined' }),
    ).toBeVisible();
    expect((await h.worker.evaluate(() => chrome.permissions.getAll())).origins ?? []).toEqual([]);
    expect(await h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual(
      [],
    );
  });

  test('enabling and disabling on an already-open page needs no reload', async () => {
    const page = await h.context.newPage();
    await page.goto('http://localhost:4173');
    const studio = await grant(h);
    await nativeFocus(page);
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await nativeFocus(studio);
    await studio.getByLabel('Enable left-click effects', { exact: true }).uncheck();
    await expect(studio.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
    await page.goto('http://localhost:4173');
    await nativeFocus(page);
    const before = (await observations(h.worker)).plays.length;
    await page.locator('#ordinary').click();
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect((await observations(h.worker)).plays).toHaveLength(before);
    expect(await h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual(
      [],
    );
  });

  for (const scenario of [
    'spa',
    'hash',
    'shadow',
    'download',
    'new-tab',
    'ctrl',
    'middle',
    'sensitive',
    'reduced-motion',
    'synthetic',
    'inline',
    'ping',
    'referrer',
    'base-target',
  ] as const) {
    test(`keeps ${scenario} native without an outgoing render`, async () => {
      await grant(h);
      const page = await source(h, scenario === 'sensitive' ? '/sensitive-form' : '/');
      if (scenario === 'reduced-motion') await page.emulateMedia({ reducedMotion: 'reduce' });
      if (scenario === 'hash')
        await page
          .locator('#ordinary')
          .evaluate((link) => link.setAttribute('href', '#native-anchor'));
      if (scenario === 'inline')
        await page.locator('#ordinary').evaluate((link) => link.setAttribute('onclick', 'void 0'));
      if (scenario === 'ping')
        await page.locator('#ordinary').evaluate((link) => link.setAttribute('ping', '/ping'));
      if (scenario === 'referrer')
        await page
          .locator('#ordinary')
          .evaluate((link) => link.setAttribute('referrerpolicy', 'no-referrer'));
      if (scenario === 'new-tab')
        await page.locator('#ordinary').evaluate((link) => link.setAttribute('target', '_blank'));
      if (scenario === 'base-target')
        await page.evaluate(() => {
          const base = document.createElement('base');
          base.target = '_blank';
          document.head.append(base);
        });
      if (scenario === 'download')
        await page.locator('#ordinary').evaluate((link) => {
          link.setAttribute('href', '/download');
          link.setAttribute('download', 'fixture.txt');
        });
      const link = page.locator(
        scenario === 'spa' ? '#spa' : scenario === 'shadow' ? '#shadow a' : '#ordinary',
      );
      if (scenario === 'synthetic')
        await link.evaluate((node) => (node as HTMLAnchorElement).click());
      else
        await link.click({
          ...(scenario === 'ctrl' ? { modifiers: ['Control' as const] } : {}),
          ...(scenario === 'middle' ? { button: 'middle' as const } : {}),
        });
      await page.waitForTimeout(850);
      expect((await observations(h.worker)).plays).toEqual([]);
      if (scenario === 'spa') await expect(page).toHaveURL('http://localhost:4173/spa-route');
      if (scenario === 'hash') await expect(page).toHaveURL('http://localhost:4173/#native-anchor');
      if (['new-tab', 'base-target', 'ctrl', 'middle'].includes(scenario)) {
        expect(page.url()).toBe('http://localhost:4173/');
        expect(
          h.context.pages().some((tab) => tab.url() === 'http://localhost:4174/destination'),
        ).toBe(true);
      }
    });
  }

  for (const fault of ['delayReads', 'delayRenderer', 'delayCommit'] as const) {
    test(`${fault}: a stalled worker or late renderer/commit cannot strand or duplicate the GET`, async () => {
      await grant(h);
      const page = await source(h);
      const requests = countNavigation(page);
      await setFault(h.worker, fault);
      const start = Date.now();
      await page.locator('#ordinary').click({ noWaitAfter: true });
      await expect(page).toHaveURL('http://localhost:4174/destination');
      expect(Date.now() - start).toBeLessThan(1200);
      await page.waitForTimeout(1600);
      expect(requests).toEqual(['http://localhost:4174/destination']);
      expect((await observations(h.worker)).captures).toBe(0);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    });
  }

  for (const cancellation of [
    'Escape',
    'tab-switch',
    'href-change',
    'disable',
    'revoke',
    'exclude',
  ] as const) {
    test(`${cancellation} cancels or safely settles a pending click`, async () => {
      await grant(h);
      const page = await source(h);
      await setFault(h.worker, 'delayRenderer');
      const requests = countNavigation(page);
      await page.locator('#ordinary').click({ noWaitAfter: true });
      await expect.poll(async () => (await observations(h.worker)).checks).toBeGreaterThan(0);
      if (cancellation === 'Escape') await page.keyboard.press('Escape');
      if (cancellation === 'tab-switch') {
        const other = await h.context.newPage();
        await other.goto('about:blank');
        await nativeFocus(other);
      }
      if (cancellation === 'href-change')
        await page
          .locator('#ordinary')
          .evaluate((link) => link.setAttribute('href', 'http://localhost:4174/changed'));
      if (cancellation === 'disable' || cancellation === 'exclude')
        await h.worker.evaluate(
          ({ defaults, cancellation }) =>
            chrome.storage.local.set({
              preferences: {
                ...defaults,
                leftClickEnabled: cancellation !== 'disable',
                leftClickOrigins: ['http://localhost:4173'],
                siteRules:
                  cancellation === 'exclude'
                    ? [{ origin: 'http://localhost:4173', excluded: true }]
                    : [],
              },
            }),
          { defaults, cancellation },
        );
      if (cancellation === 'revoke')
        await h.worker.evaluate(() =>
          chrome.permissions.remove({ origins: ['http://localhost:4173/*'] }),
        );
      await page.waitForTimeout(1800);
      if (['disable', 'revoke', 'exclude'].includes(cancellation))
        expect(requests).toEqual(['http://localhost:4174/destination']);
      else {
        expect(requests).toEqual([]);
        expect(page.url()).toBe('http://localhost:4173/');
      }
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
      if (['disable', 'revoke', 'exclude'].includes(cancellation))
        expect(
          await h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
        ).toEqual([]);
    });
  }

  test('an unowned request and commit cannot navigate', async () => {
    await grant(h);
    const page = await source(h);
    const result = await h.worker.evaluate(async () => {
      const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]!;
      return chrome.scripting.executeScript({
        target: { tabId: tab.id! },
        world: 'ISOLATED',
        func: () =>
          chrome.runtime.sendMessage({
            v: 1,
            type: 'left-click',
            requestId: crypto.randomUUID(),
            target: 'http://localhost:4174/destination',
            createdAt: Date.now(),
          }),
      });
    });
    expect(result[0]?.result).toMatchObject({ ok: true });
    await h.worker.evaluate(async () => {
      const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]!;
      return chrome.tabs.sendMessage(
        tab.id!,
        {
          v: 1,
          type: 'left-click-commit',
          requestId: crypto.randomUUID(),
          target: 'http://localhost:4174/destination',
        },
        { frameId: 0 },
      );
    });
    await page.waitForTimeout(850);
    expect(page.url()).toBe('http://localhost:4173/');
    expect((await observations(h.worker)).plays).toEqual([]);
  });

  test('actual worker termination releases the held GET exactly once', async () => {
    await grant(h);
    const page = await source(h);
    const requests = countNavigation(page);
    await setFault(h.worker, 'delayReads');
    const cdp = await h.context.browser()!.newBrowserCDPSession();
    const target = (await cdp.send('Target.getTargets')).targetInfos.find(
      (item) => item.type === 'service_worker' && item.url === h.worker.url(),
    );
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await cdp.send('Target.closeTarget', { targetId: target!.targetId });
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await page.waitForTimeout(900);
    expect(requests).toEqual(['http://localhost:4174/destination']);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    await cdp.detach();
  });

  test('permission is shared safely with arrivals and the master pause disarms both modes', async () => {
    const studio = await grant(h);
    await openDetails(studio, 'advanced-settings-details');
    await studio.locator('#origin').fill('http://localhost:4173');
    await studio.getByRole('button', { name: 'Allow arrival', exact: true }).click();
    await expect(studio.locator('#status')).toContainText('Arrival enabled');
    await studio.getByRole('button', { name: 'Remove left-click site', exact: true }).click();
    await expect
      .poll(() => h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()))
      .toMatchObject([{ id: 'portalfx-arrival-v1' }]);
    expect((await h.worker.evaluate(() => chrome.permissions.getAll())).origins).toContain(
      'http://localhost:4173/*',
    );
    await studio.locator('#enabled').uncheck();
    await expect
      .poll(() => h.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()))
      .toEqual([]);
  });

  test('BFCache, POST forms and unapproved destinations never replay an outgoing intent', async () => {
    await grant(h);
    const page = await source(h);
    await page.locator('input[name="synthetic"]').fill('synthetic preserved value');
    await page.getByRole('button', { name: 'Submit POST', exact: true }).click();
    await expect(page).toHaveURL('http://localhost:4173/submit');
    expect((await observations(h.worker)).plays).toEqual([]);
    await page.goto('http://localhost:4174/destination');
    await nativeFocus(page);
    await page
      .locator('#ordinary')
      .evaluate((link) => link.setAttribute('href', 'http://localhost:4173/return'));
    await page.locator('#ordinary').click();
    await expect(page).toHaveURL('http://localhost:4173/return');
    expect((await observations(h.worker)).plays).toEqual([]);
    await page.goBack();
    await page.waitForTimeout(850);
    expect((await observations(h.worker)).plays).toEqual([]);
  });

  test('clicks on child spans with base[href], duplicate target=_blank links and non-focusing mousedown still transition', async () => {
    await grant(h);
    const page = await source(h);
    const requests = countNavigation(page);
    await page.evaluate(() => {
      const base = document.createElement('base');
      base.href = 'http://localhost:4173/';
      document.head.append(base);
      const link = document.querySelector<HTMLAnchorElement>('#ordinary')!;
      link.innerHTML = '<span id="inner-span">Nested link label</span>';
      document
        .querySelector('#inner-span')!
        .addEventListener('mousedown', (event) => event.preventDefault());
      const duplicate = document.createElement('a');
      duplicate.href = 'http://localhost:4174/destination';
      duplicate.target = '_blank';
      duplicate.textContent = 'Open copy in new tab';
      document.body.append(duplicate);
    });
    await page.locator('#inner-span').click({ noWaitAfter: true });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect(requests).toEqual(['http://localhost:4174/destination']);
    const result = await h.diagnostics();
    expect(result.outcome).toBe('navigation-requested');
    expect(result.capture).toBe('procedural');
  });

  test('optional left-click snapshots capture real pixels when allowed and revert to procedural when disabled', async () => {
    const studio = await grant(h);
    await studio.getByRole('button', { name: 'Allow left-click snapshots', exact: true }).click();
    await studio.waitForTimeout(1100);
    nativeKeys('Tab', 'Return');
    await expect(
      studio.getByRole('status').filter({ hasText: 'Left-click page snapshots enabled.' }),
    ).toBeVisible();

    const page = await source(h);
    const requests = countNavigation(page);
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    expect(requests).toEqual(['http://localhost:4174/destination']);
    const afterGrant = await observations(h.worker);
    expect(afterGrant.captures).toBe(1);
    expect(afterGrant.plays).toEqual([{ stage: 'outgoing', pixels: true }]);
    const snapshotResult = await h.diagnostics();
    expect(snapshotResult.outcome).toBe('navigation-requested');
    expect(snapshotResult.capture).toBe('snapshot');

    await studio.bringToFront();
    await studio.getByRole('button', { name: 'Disable left-click snapshots', exact: true }).click();
    await expect(
      studio.getByRole('status').filter({ hasText: 'Left-click snapshots disabled.' }),
    ).toBeVisible();

    const fallbackPage = await source(h);
    await fallbackPage.locator('#ordinary').click({ noWaitAfter: true });
    await expect(fallbackPage.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(fallbackPage).toHaveURL('http://localhost:4174/destination');
    const afterDisable = await observations(h.worker);
    expect(afterDisable.captures).toBe(1);
    expect(afterDisable.plays).toEqual([
      { stage: 'outgoing', pixels: true },
      { stage: 'outgoing', pixels: false },
    ]);
    expect((await h.diagnostics()).capture).toBe('procedural');
  });

  test('all-websites mode animates unlisted origins and partial-DOM URL path changes while ignoring query params', async () => {
    const studio = await h.context.newPage();
    await studio.goto(h.optionsUrl);
    await expect(studio.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
    await nativeFocus(studio);
    await studio.getByRole('button', { name: 'Allow left-click snapshots', exact: true }).click();
    await studio.waitForTimeout(1100);
    nativeKeys('Tab', 'Return');
    await expect(
      studio.getByRole('status').filter({ hasText: 'Left-click page snapshots enabled.' }),
    ).toBeVisible();

    // Visit http://localhost:4174 (not added to leftClickOrigins manually).
    const page = await h.context.newPage();
    await page.goto('http://localhost:4174/');
    await nativeFocus(page);
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const qLink = document.createElement('a');
      qLink.id = 'query-only-link';
      qLink.href = 'http://localhost:4174/?page=2';
      qLink.textContent = 'Query filter';
      qLink.addEventListener('click', (event) => {
        event.preventDefault();
        history.pushState({}, '', '/?page=2');
      });
      const spaBtn = document.createElement('button');
      spaBtn.id = 'spa-path-btn';
      spaBtn.textContent = 'SPA route';
      spaBtn.addEventListener('click', () => {
        history.pushState({}, '', '/partial-dom-route?tab=overview');
        document.body.insertAdjacentHTML('beforeend', '<p id="partial-dom">Updated node</p>');
      });
      document.body.append(qLink, spaBtn);
    });

    // Query-parameter-only URL change should not trigger a transition.
    await page.locator('#query-only-link').click();
    await expect(page).toHaveURL('http://localhost:4174/?page=2');
    await page.waitForTimeout(300);
    expect((await observations(h.worker)).plays).toEqual([]);

    // Pathname change with partial DOM update should open an arrival reveal immediately without freezing new content.
    await page.locator('#spa-path-btn').click();
    await expect(page).toHaveURL('http://localhost:4174/partial-dom-route?tab=overview');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('#partial-dom')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    const spaObs = await observations(h.worker);
    expect(spaObs.captures).toBe(0);
    expect(spaObs.plays).toEqual([{ stage: 'arrival', pixels: false }]);
    const spaDiag = await h.diagnostics();
    expect(spaDiag.outcome).toBe('completed');
    expect(spaDiag.capture).toBe('procedural');
    expect(spaDiag.elapsedMs).toBeGreaterThanOrEqual(500);

    // In-app back button (history.back()) should also trigger cleanly.
    await page.evaluate(() => {
      const backBtn = document.createElement('button');
      backBtn.id = 'in-app-back';
      backBtn.textContent = 'Back';
      backBtn.addEventListener('click', () => history.back());
      document.body.append(backBtn);
    });
    await page.locator('#in-app-back').click();
    await expect(page).toHaveURL('http://localhost:4174/?page=2');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    // Full-page link with rel="noreferrer" & analytics onclick on the unlisted origin should play outgoing snapshot before navigation.
    await page.evaluate(() => {
      const link = document.querySelector<HTMLAnchorElement>('#ordinary')!;
      link.setAttribute('rel', 'noreferrer');
      link.setAttribute('onclick', 'void 0');
    });
    await page.waitForTimeout(650);
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    expect((await observations(h.worker)).overlayInjects).toBe(1);

    // Browser Back button (history / BFCache restore) should also trigger arrival transition.
    await page.goBack();
    await expect(page).toHaveURL('http://localhost:4174/?page=2');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    const finalObs = await observations(h.worker);
    expect(finalObs.captures).toBe(1);
    expect(finalObs.overlayInjects).toBeLessThanOrEqual(2);
    expect(finalObs.plays).toEqual([
      { stage: 'arrival', pixels: false },
      { stage: 'arrival', pixels: false },
      { stage: 'outgoing', pixels: true },
      { stage: 'arrival', pixels: false },
    ]);
  });

  test('rapid consecutive route switches, in-app router.back() with scroll restoration, and browser Forward trigger effects reliably', async () => {
    await grantAllSites(h);

    const page = await h.context.newPage();
    await page.goto('http://localhost:4174/');
    await nativeFocus(page);
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      document.body.style.minHeight = '2000px';
      const r1 = document.createElement('button');
      r1.id = 'route-one';
      r1.textContent = 'Route 1';
      r1.addEventListener('click', () => history.pushState({}, '', '/rapid-1'));
      const r2 = document.createElement('button');
      r2.id = 'route-two';
      r2.textContent = 'Route 2';
      r2.addEventListener('click', () => history.pushState({}, '', '/rapid-2'));
      const backBtn = document.createElement('button');
      backBtn.id = 'router-back';
      backBtn.textContent = 'Router Back';
      backBtn.addEventListener('click', () => history.back());
      window.addEventListener('popstate', () => {
        window.scrollTo(0, 140);
      });
      document.body.append(r1, r2, backBtn);
    });

    // Rapid consecutive switches: trigger Route 1 then immediately switch to Route 2 mid-animation.
    await page.locator('#route-one').click();
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await page.locator('#route-two').click();
    await expect(page).toHaveURL('http://localhost:4174/rapid-2');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    // In-app router.back() with simulated SPA scroll restoration.
    const playsBeforeBack = (await observations(h.worker)).plays.length;
    await h.worker.evaluate(() => {
      (
        globalThis as typeof globalThis & { leftClickEvidence: Observations }
      ).leftClickEvidence.updateQueryAtRouteBegin = true;
    });
    await page.locator('#router-back').click();
    await expect(page).toHaveURL('http://localhost:4174/rapid-1?restored-filter=1');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
    const afterBack = await observations(h.worker);
    expect(afterBack.queryReportedBeforeBegin).toBe(true);
    expect(afterBack.plays.slice(playsBeforeBack)).toEqual([{ stage: 'arrival', pixels: false }]);

    // Browser Forward (Redo) from /rapid-1 -> /rapid-2 must trigger an effect cleanly.
    await page.goForward();
    await expect(page).toHaveURL('http://localhost:4174/rapid-2');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    // Browser Back (Undo) from /rapid-2 -> /rapid-1 -> / must both trigger reliably.
    await page.goBack();
    await expect(page).toHaveURL('http://localhost:4174/rapid-1?restored-filter=1');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL('http://localhost:4174/');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    // Repeat Browser Forward again to confirm repeated Undo/Redo never goes stale.
    await page.goForward();
    await expect(page).toHaveURL('http://localhost:4174/rapid-1?restored-filter=1');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);

    const obs = await observations(h.worker);
    expect(obs.plays.length).toBeGreaterThanOrEqual(6);
    expect(obs.plays.every((p) => p.stage === 'arrival' && p.pixels === false)).toBe(true);
  });

  test('native Chrome Back and in-app Back reveal query-based views while filter edits stay quiet', async () => {
    await grantAllSites(h);
    const page = await source(h, '/items?view=one');
    const requests = countNavigation(page);
    await page.evaluate(() => {
      const button = (id: string, click: () => void) => {
        const node = document.createElement('button');
        node.id = id;
        node.textContent = id;
        node.addEventListener('click', click);
        document.body.prepend(node);
      };
      button('open-two', () => history.pushState({}, '', '?view=two'));
      button('open-three', () => history.pushState({}, '', '?view=three'));
      button('in-app-back', () => history.back());
      button('open-fragment', () => history.pushState({}, '', '#section'));
    });
    const overlay = page.locator('[data-portalfx-overlay]');
    await page.locator('#open-two').click();
    await page.locator('#open-three').click();
    await page.locator('#open-fragment').click();
    nativeKeys('alt+Left');
    await expect(page).toHaveURL('http://localhost:4173/items?view=three');
    await page.waitForTimeout(250);
    expect((await observations(h.worker)).plays).toEqual([]);

    await page.locator('#in-app-back').click();
    await expect(page).toHaveURL('http://localhost:4173/items?view=two');
    await expect(overlay).toHaveCount(1);
    await expect(overlay).toHaveCount(0);

    nativeKeys('alt+Left');
    await expect(page).toHaveURL('http://localhost:4173/items?view=one');
    await expect(overlay).toHaveCount(1);
    await expect(overlay).toHaveCount(0);

    nativeKeys('alt+Right');
    await expect(page).toHaveURL('http://localhost:4173/items?view=two');
    await expect(overlay).toHaveCount(1);
    await expect(overlay).toHaveCount(0);
    expect(requests).toEqual([]);
    const historyObs = await observations(h.worker);
    expect(historyObs).toMatchObject({
      captures: 0,
      plays: Array.from({ length: 3 }, () => ({ stage: 'arrival', pixels: false })),
    });
    expect(historyObs.playMeta.map((entry) => entry.direction)).toEqual([-1, -1, 1]);
  });

  test('left-click anchor originUv, pinned site favorite, and shuffle rotate effects cleanly', async () => {
    await grant(h);
    await h.worker.evaluate((preferences) => chrome.storage.local.set({ preferences }), {
      ...defaults,
      leftClickEnabled: true,
      leftClickOrigins: ['http://localhost:4173'],
      defaultEffect: 'black-hole',
      shuffleEffects: true,
      siteRules: [{ origin: 'http://localhost:4173', excluded: false, effectId: 'cyber-glitch' }],
    });
    const page = await source(h);
    await page.evaluate(() => {
      const link = document.querySelector<HTMLAnchorElement>('#ordinary');
      if (link) {
        link.style.position = 'fixed';
        link.style.left = '80%';
        link.style.top = '20%';
      }
    });
    await page.locator('#ordinary').click({ noWaitAfter: true });
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
    await expect(page).toHaveURL('http://localhost:4174/destination');
    const obs = await observations(h.worker);
    expect(obs.playMeta[0]?.effectId).toBe('cyber-glitch');
    expect(obs.playMeta[0]?.originUv?.[0]).toBeGreaterThan(0.65);
    expect(obs.playMeta[0]?.originUv?.[1]).toBeGreaterThan(0.6);
  });
});

for (const bfcache of [false, true]) {
  test(`native Chrome Back restores a document and reveals it once (BFCache ${bfcache ? 'enabled' : 'disabled'})`, async () => {
    test.skip(!native, 'Requires a native Chrome Back shortcut and site-access prompt.');
    const h = await launchExtension({ bfcache });
    try {
      await instrument(h.worker);
      await grantAllSites(h);
      const page = await h.context.newPage();
      await page.addInitScript(() => {
        window.addEventListener('pageshow', (event) => {
          document.documentElement.dataset.historyRestored = String(event.persisted);
        });
      });
      await page.goto('http://localhost:4173/history-first');
      await nativeFocus(page);
      // Keep the same tab and use the real link to build its browser history.
      await page.locator('#ordinary').click();
      await expect(page).toHaveURL('http://localhost:4174/destination');
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
      const before = (await observations(h.worker)).plays.length;
      nativeKeys('alt+Left');
      await expect(page).toHaveURL('http://localhost:4173/history-first');
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(1);
      await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
      const restored = await page.locator('html').getAttribute('data-history-restored');
      console.log('Chrome Back restored from BFCache:', restored);
      expect(restored).toBe(bfcache ? 'true' : 'false');
      expect((await observations(h.worker)).plays.slice(before)).toEqual([
        { stage: 'arrival', pixels: false },
      ]);
    } finally {
      await h.context.close();
    }
  });
}
