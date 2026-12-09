import { expect, test } from '@playwright/test';
import { launchExtension } from './support/extension';

function hasPixelPayload(value: unknown): boolean {
  if (typeof value === 'string') return value.startsWith('data:image/') || value.length > 4096;
  if (Array.isArray(value)) return value.some(hasPixelPayload);
  if (value && typeof value === 'object') {
    return Object.values(value).some(hasPixelPayload);
  }
  return false;
}

test('zero unwanted network requests, zero broad permissions, zero idle RAFs, and zero stored pixels', async () => {
  const { context, optionsUrl, worker } = await launchExtension();
  const popupUrl = optionsUrl.replace('options.html', 'popup.html');
  const disallowedRequests: string[] = [];

  context.on('request', (req) => {
    const u = req.url();
    const ok =
      u.startsWith('chrome-extension://') ||
      u.startsWith('http://localhost:') ||
      u.startsWith('http://127.0.0.1:') ||
      u.startsWith('data:') ||
      u.startsWith('blob:');
    if (!ok) disallowedRequests.push(u);
  });

  try {
    // 1. Verify least-privilege install permissions
    const installedPerms = await worker.evaluate(() => chrome.permissions.getAll());
    expect(installedPerms.origins ?? []).toEqual([]);
    expect([...(installedPerms.permissions ?? [])].sort()).toEqual([
      'activeTab',
      'contextMenus',
      'scripting',
      'storage',
    ]);

    // 2. Verify zero idle requestAnimationFrame loops or WebGL contexts on idle Studio / test page
    const fixture = await context.newPage();
    await fixture.addInitScript(() => {
      let rafScheduled = 0;
      const origRaf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        rafScheduled++;
        return origRaf(cb);
      };
      Object.defineProperty(window, '__pfxIdleRafCount', { get: () => rafScheduled });
    });
    await fixture.goto('http://localhost:4173');
    await fixture.waitForTimeout(350);
    expect(
      await fixture.evaluate(
        () => (window as unknown as { __pfxIdleRafCount: number }).__pfxIdleRafCount,
      ),
    ).toBe(0);
    expect(await fixture.locator('canvas').count()).toBe(0);

    // 3. Exercise Studio + Popup completely offline and inspect local & session storage for pixel leaks
    const studio = await context.newPage();
    await studio.goto(optionsUrl);
    await expect(studio.getByRole('heading', { name: 'PortalFX Studio' })).toBeVisible();
    await studio.getByRole('button', { name: 'Launch live preview' }).click();
    await expect(studio.getByLabel('Live WebGL effect preview.')).toBeVisible();
    await studio.getByRole('button', { name: 'Return to static canvas' }).click();

    const popup = await context.newPage();
    await popup.goto(popupUrl);
    await expect(popup.getByRole('button', { name: 'Play on this page' })).toBeFocused();

    const localDump = await worker.evaluate(() => chrome.storage.local.get(null));
    const sessionDump = await worker.evaluate(() => chrome.storage.session.get(null));
    expect(hasPixelPayload(localDump)).toBe(false);
    expect(hasPixelPayload(sessionDump)).toBe(false);
    expect(disallowedRequests).toEqual([]);
  } finally {
    await context.close();
  }
});

test('stale worker session markers, expired tickets, and rapid tab switching leave clean state', async () => {
  const { context, worker, optionsUrl } = await launchExtension();
  try {
    // Seed stale/expired session storage markers as if worker terminated mid-session
    await worker.evaluate(async () => {
      await chrome.storage.session.set({
        'arrivalTicket:999': {
          sessionId: '00000000-0000-4000-8000-000000000001',
          sourceDocumentId: 'doc-old',
          origin: 'http://localhost:4174',
          effectId: 'black-hole',
          createdAt: Date.now() - 60_000,
          expiresAt: Date.now() - 30_000,
        },
        'commit:999': {
          sessionId: '00000000-0000-4000-8000-000000000001',
          documentId: 'doc-old',
          expiresAt: Date.now() - 30_000,
        },
        captureLease: { lastAt: 'bad', until: 'bad' },
      });
    });

    // Rapidly open & switch multiple tabs; verify no orphan overlays attach
    const pages = [];
    for (let i = 0; i < 4; i++) {
      const tab = await context.newPage();
      await tab.goto('http://localhost:4173');
      await tab.bringToFront();
      pages.push(tab);
    }
    const studio = await context.newPage();
    await studio.goto(optionsUrl);
    await expect(studio.getByRole('heading', { name: 'PortalFX Studio' })).toBeVisible();

    for (const tab of pages) {
      expect(await tab.locator('[data-portalfx-overlay]').count()).toBe(0);
    }
  } finally {
    await context.close();
  }
});

test('accessibility structure, reduced-motion preference, and 64 MiB max-overlay headroom pass', async () => {
  const { context, optionsUrl } = await launchExtension();
  try {
    // 1. Studio accessibility: landmarks, unique H1, labeled interactive controls, keyboard navigation
    const studio = await context.newPage();
    await studio.goto(optionsUrl);
    const a11y = await studio.evaluate(() => {
      const h1s = document.querySelectorAll('h1').length;
      const header = Boolean(document.querySelector('header'));
      const nav = Boolean(document.querySelector('nav[aria-label]'));
      const main = Boolean(document.querySelector('main'));
      const controls = [...document.querySelectorAll('button, input, select, textarea, a[href]')];
      const unlabeled = controls
        .filter((el) => {
          const text = (el.textContent ?? '').trim();
          const label = el.getAttribute('aria-label') ?? '';
          const id = el.getAttribute('id');
          const forLabel = id ? document.querySelector(`label[for="${id}"]`) : null;
          const wrappingLabel = el.closest('label');
          return !text && !label && !forLabel && !wrappingLabel;
        })
        .map((el) => el.outerHTML.slice(0, 80));
      return { h1s, header, nav, main, unlabeled, controlCount: controls.length };
    });
    expect(a11y.h1s).toBe(1);
    expect(a11y.header && a11y.nav && a11y.main).toBe(true);
    expect(a11y.unlabeled).toEqual([]);
    expect(a11y.controlCount).toBeGreaterThan(20);

    // 2. Reduced-motion emulation renders static settled preview without spinning autoplay
    await studio.emulateMedia({ reducedMotion: 'reduce' });
    await studio.reload();
    await expect(studio.getByLabel('Reduced-motion preview')).toBeChecked();
    await studio.getByRole('button', { name: 'Launch live preview' }).click();
    await expect(studio.getByText(/Live WebGL \(paused\)/)).toBeVisible();

    // 3. Max-resolution 1920x1080 @ DPR 2 under strict 64 MiB overlay scope adapts safely
    const bench = await context.newPage();
    await bench.goto('http://127.0.0.1:4175/benchmark.html');
    const highResult = await bench.evaluate(() =>
      window.portalFxBenchmark.run({
        effectId: 'reality-shatter',
        quality: 'high',
        width: 1920,
        height: 1080,
        dpr: 2,
        durationMs: 600,
        bloom: true,
        physicsMode: 'impulse',
        density: 220,
        limitBytes: 64 * 1024 * 1024,
      }),
    );
    expect(highResult.metrics.state).toBe('completed');
    expect(highResult.metrics.resources).toMatchObject({ live: 0, bytes: 0, errors: 0 });
    expect(highResult.metrics.resources.peakBytes).toBeLessThanOrEqual(64 * 1024 * 1024);
    expect(['medium', 'low']).toContain(highResult.renderer.tier);
  } finally {
    await context.close();
  }
});
