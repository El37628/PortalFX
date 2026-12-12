import { expect, test } from '@playwright/test';
import { MAX_PRESET_BYTES } from '@portalfx/contracts';
import { launchExtension, openDetails } from './support/extension';

test('onboarding dismisses persistently and WebGL loads lazily only while visible', async () => {
  const { context, optionsUrl, worker } = await launchExtension();
  try {
    const page = await context.newPage();
    await page.goto(optionsUrl);

    await expect(
      page.getByRole('heading', { name: 'Get started in three local steps' }),
    ).toBeVisible();
    // Interactive 3-step tour navigation before dismissing.
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Choose manual or automatic/ })).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss guide' }).click();
    await expect(
      page.getByRole('heading', { name: 'Get started in three local steps' }),
    ).toHaveCount(0);

    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Get started in three local steps' }),
    ).toHaveCount(0);

    // Static gallery and 2D sample load first with no automatic WebGL preview.
    await expect(page.getByText('Static 2D sample')).toBeVisible();
    await expect(
      page.getByLabel('Original synthetic sample page. No real browsing data.'),
    ).toBeVisible();
    await expect(page.getByLabel('Live WebGL effect preview.')).toBeHidden();

    // Launch live preview on visible Studio.
    await page.getByRole('button', { name: 'Launch live preview' }).click();
    await expect(page.getByLabel('Live WebGL effect preview.')).toBeVisible();
    await expect
      .poll(async () => {
        const text = await page.getByLabel('Preview quality and performance metrics').textContent();
        return text ?? '';
      })
      .toContain('ms');

    // Transitioning tab visibility to hidden disposes the active WebGL preview.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
    });
    await expect(page.getByText('Static 2D sample')).toBeVisible();
    await expect(page.getByLabel('Live WebGL effect preview.')).toBeHidden();

    const stored = await worker.evaluate(
      async () => (await chrome.storage.local.get('preferences')).preferences,
    );
    expect(stored).toMatchObject({ schemaVersion: 4, onboardingDismissed: true });
  } finally {
    await context.close();
  }
});

test('schema parameter editing, preset export/import preview, and strict bounds work cleanly', async () => {
  const { context, optionsUrl, worker } = await launchExtension();
  try {
    const page = await context.newPage();
    await page.goto(optionsUrl);

    await page.getByRole('button', { name: /Black Hole/ }).click();
    await expect(page.getByRole('heading', { name: 'Black Hole parameters' })).toBeVisible();

    await page.getByLabel('Disk palette').selectOption('violet');
    // Changing a look control immediately updates the live preview so users see what changed.
    await expect(page.getByLabel('Live WebGL effect preview.')).toBeVisible();
    await page.getByLabel('Spiral dust particles').uncheck();
    await expect
      .poll(() =>
        worker.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences),
      )
      .toMatchObject({
        defaultEffect: 'black-hole',
        effectParameters: {
          'black-hole': {
            palette: 'violet',
            particles: false,
          },
        },
      });

    // Save preset & export JSON.
    await page.getByLabel('Save active configuration').fill('Violet Void');
    await page.getByRole('button', { name: 'Save preset' }).click();
    await expect(page.getByText('Saved presets (1/32)')).toBeVisible();

    await openDetails(page, 'preset-json-details');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const exported = await page.getByLabel('Exported preset JSON').inputValue();
    expect(JSON.parse(exported)).toMatchObject({
      schemaVersion: 1,
      effectId: 'black-hole',
      params: { palette: 'violet', particles: false },
    });

    // Reset defaults reverts parameters cleanly.
    await page.getByRole('button', { name: 'Reset defaults' }).click();
    await expect(page.getByLabel('Disk palette')).toHaveValue('amber');
    await expect(page.getByLabel('Spiral dust particles')).toBeChecked();

    // Reject malformed, oversized (>64 KiB), and out-of-range imports without changing settings.
    const importBox = page.getByLabel('Import preset JSON');
    await importBox.fill('{invalid');
    await page.getByRole('button', { name: 'Inspect JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('not valid JSON');

    await importBox.fill('x'.repeat(MAX_PRESET_BYTES + 10));
    await page.getByRole('button', { name: 'Inspect JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('64 KiB');

    await importBox.fill(
      JSON.stringify({
        schemaVersion: 1,
        effectId: 'reality-shatter',
        label: 'Bad Bounds',
        params: { density: 999 },
      }),
    );
    await page.getByRole('button', { name: 'Inspect JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('Preset rejected');

    // Valid import previews cleanly before applying.
    await importBox.fill(
      JSON.stringify({
        schemaVersion: 1,
        effectId: 'reality-shatter',
        label: 'Crystal Test',
        params: {
          density: 84,
          impact: 1.1,
          gravity: 1.2,
          shardDepth: 0.028,
          glints: 0.75,
          physicsMode: 'impulse',
          bloom: false,
        },
      }),
    );
    await page.getByRole('button', { name: 'Inspect JSON' }).click();
    await expect(page.getByLabel('Staged preset preview')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Black Hole parameters' })).toBeVisible();

    await page.getByRole('button', { name: 'Apply imported preset' }).click();
    await expect(page.getByRole('heading', { name: 'Reality Shatter parameters' })).toBeVisible();
    await expect(page.getByText('Saved presets (2/32)')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('popup stays lightweight, keyboard-accessible, and updates settings cleanly', async () => {
  const { context, optionsUrl, worker } = await launchExtension();
  const popupUrl = optionsUrl.replace('options.html', 'popup.html');
  try {
    const popup = await context.newPage();
    await popup.goto(popupUrl);

    await expect(popup.getByRole('button', { name: 'Play on this page' })).toBeFocused();
    await popup.getByLabel('Default effect').selectOption('black-hole');
    await popup.getByLabel('Quality tier').selectOption('medium');
    await popup.getByLabel('Studio audio cues').check();

    await expect
      .poll(() =>
        worker.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences),
      )
      .toMatchObject({
        schemaVersion: 4,
        defaultEffect: 'black-hole',
        quality: 'medium',
        sound: { enabled: true },
      });

    // Studio keyboard skip link and narrow viewport layout fit without horizontal overflow.
    const studio = await context.newPage();
    await studio.setViewportSize({ width: 390, height: 844 });
    await studio.goto(optionsUrl);
    await studio.bringToFront();
    await expect(studio.getByRole('heading', { name: 'PortalFX Studio' })).toBeVisible();
    await studio.keyboard.press('Tab');
    await expect(studio.getByRole('link', { name: 'Skip to Studio workspace' })).toBeFocused();

    const overflow = await studio.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    // Invalid permission origin is rejected without adding any scripts.
    await openDetails(studio, 'advanced-settings-details');
    await studio.locator('#origin').fill('not-an-origin');
    await studio.getByRole('button', { name: 'Allow arrival' }).click();
    await expect(studio.getByText('Enter a clean http:// or https:// origin.')).toBeVisible();
    expect(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).toEqual([]);
  } finally {
    await context.close();
  }
});

test('studio shows all 6 effects, shuffle toggle, per-site pinned favorite, and narrow layout safety', async () => {
  const { context, optionsUrl } = await launchExtension();
  const popupUrl = new URL('popup.html', optionsUrl).href;
  try {
    const studio = await context.newPage();
    await studio.setViewportSize({ width: 390, height: 844 });
    await studio.goto(optionsUrl);
    await expect(studio.getByText('6 effects')).toBeVisible();

    await studio.getByLabel('Shuffle effects', { exact: true }).check();
    await studio
      .getByLabel('Origin to pin', { exact: true })
      .fill('https://pinned.example.test/path');
    await studio.getByLabel('Favorite effect', { exact: true }).selectOption('cyber-glitch');
    await studio.getByRole('button', { name: 'Pin site effect', exact: true }).click();
    await expect(
      studio
        .getByRole('list', { name: 'Pinned site effects' })
        .getByText('https://pinned.example.test'),
    ).toBeVisible();

    const overflow = await studio.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    const popup = await context.newPage();
    await popup.goto(popupUrl);
    await expect(popup.getByLabel('Shuffle effects', { exact: true })).toBeChecked();
    await popup.getByLabel('Shuffle effects', { exact: true }).uncheck();
    await expect(studio.getByLabel('Shuffle effects', { exact: true })).not.toBeChecked();
  } finally {
    await context.close();
  }
});
