import { phaseArtifacts } from './support/evidence';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchExtension, native, nativeFocus, nativeKeys } from './support/extension';

const artifactDir = phaseArtifacts;

interface Inspector {
  state: string;
  elapsedMs: number;
  decodeMs: number;
  compileMs: number;
  resources: { live: number; bytes: number; created: number; disposed: number; errors: number };
  renderer: { tier: string; drawCalls: number; postPasses: number; estimatedBytes: number };
}

async function metrics(page: Page): Promise<Inspector> {
  return JSON.parse(await page.getByTestId('engine-metrics').innerText()) as Inspector;
}

async function seek(page: Page, value: number) {
  await page.getByLabel('Timeline', { exact: true }).evaluate((input, ms) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      String(ms),
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await expect.poll(async () => (await metrics(page)).elapsedMs).toBe(value);
}

test.describe('Phase 3 flagship effects in standalone playground', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://127.0.0.1:4175');
    await expect.poll(async () => (await metrics(page))?.state).toBe('paused');
  });

  for (const effectId of [
    'black-hole',
    'dimensional-rift',
    'reality-shatter',
    'cyber-glitch',
    'ember-burn',
    'liquid-mercury',
  ] as const) {
    test(`${effectId} captures deterministic t=0..100% snapshots, stage variants, and clean disposal`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await mkdir(artifactDir, { recursive: true });
      await page.getByLabel('Effect', { exact: true }).selectOption(effectId);
      await page.getByLabel('Quality', { exact: true }).selectOption('medium');
      await expect.poll(async () => (await metrics(page)).state).toBe('paused');

      // t = 0% (in-place)
      await seek(page, 0);
      const t0 = await page.getByTestId('engine-viewport').screenshot();
      await page.getByTestId('engine-viewport').screenshot({
        path: path.join(artifactDir, `${effectId}-in-place-000.png`),
      });

      const midFrames: Buffer[] = [];
      for (const [pct, ms] of [
        ['025', 375],
        ['050', 750],
        ['075', 1125],
      ] as const) {
        await seek(page, ms);
        const shot = await page.getByTestId('engine-viewport').screenshot({
          path: path.join(artifactDir, `${effectId}-in-place-${pct}.png`),
        });
        expect(shot.equals(t0)).toBe(false);
        midFrames.push(shot);
      }

      // Deterministic scrub-away-and-back check
      await seek(page, 375);
      await seek(page, 750);
      const reseek = await page.getByTestId('engine-viewport').screenshot();
      expect(reseek.equals(midFrames[1]!)).toBe(true);

      // t = 100% in-place restores cleanly
      await seek(page, 1500);
      const t100 = await page.getByTestId('engine-viewport').screenshot({
        path: path.join(artifactDir, `${effectId}-in-place-100.png`),
      });
      expect(t100.equals(t0)).toBe(true);

      // Outgoing stage mid & end snapshots
      await page.getByLabel('Stage', { exact: true }).selectOption('outgoing');
      await expect.poll(async () => (await metrics(page)).state).toBe('paused');
      await seek(page, 900);
      const outMid = await page.getByTestId('engine-viewport').screenshot({
        path: path.join(artifactDir, `${effectId}-outgoing-060.png`),
      });
      expect(outMid.equals(t0)).toBe(false);
      await seek(page, 1500);
      await page.getByTestId('engine-viewport').screenshot({
        path: path.join(artifactDir, `${effectId}-outgoing-100.png`),
      });

      // Arrival stage progressive reveal snapshots (opaque t=0 -> mid frontier -> cleared t=100%)
      await page.getByLabel('Stage', { exact: true }).selectOption('arrival');
      await expect.poll(async () => (await metrics(page)).state).toBe('paused');
      await seek(page, 0);
      const arrival000 = await page.getByTestId('engine-viewport').screenshot();
      await seek(page, 600);
      const arrival040 = await page.getByTestId('engine-viewport').screenshot({
        path: path.join(artifactDir, `${effectId}-arrival-040.png`),
      });
      await seek(page, 1500);
      const arrival100 = await page.getByTestId('engine-viewport').screenshot();
      expect(arrival000.equals(arrival040)).toBe(false);
      expect(arrival040.equals(arrival100)).toBe(false);
      expect(arrival000.equals(arrival100)).toBe(false);

      // Low-tier fallback plays & cancels cleanly with zero retained resources
      await page.getByLabel('Stage', { exact: true }).selectOption('in-place');
      await page.getByLabel('Quality', { exact: true }).selectOption('low');
      await expect.poll(async () => (await metrics(page)).renderer.tier).toBe('low');
      await page.getByRole('button', { name: 'Replay', exact: true }).click();
      await expect.poll(async () => (await metrics(page)).state).toBe('playing');
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect.poll(async () => (await metrics(page)).resources.live).toBe(0);
      expect((await metrics(page)).resources.errors).toBe(0);
    });
  }

  test('reality-shatter deterministic impulse solver renders and scrubs identically on seek', async ({
    page,
  }) => {
    await mkdir(artifactDir, { recursive: true });
    await page.getByLabel('Effect', { exact: true }).selectOption('reality-shatter');
    await page.getByLabel('Stage', { exact: true }).selectOption('outgoing');
    await page.getByLabel('Motion solver').selectOption('impulse');
    await expect.poll(async () => (await metrics(page)).state).toBe('paused');
    await seek(page, 825);
    const first = await page.getByTestId('engine-viewport').screenshot({
      path: path.join(artifactDir, 'reality-shatter-impulse-055.png'),
    });
    await seek(page, 300);
    await seek(page, 825);
    const second = await page.getByTestId('engine-viewport').screenshot();
    expect(second.equals(first)).toBe(true);
  });

  test('36 repeated cycles across all six flagship effects (cancel and complete) leak zero resources', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.getByLabel('Duration (ms)').fill('600');
    await expect.poll(async () => (await metrics(page)).state).toBe('paused');
    for (const effectId of [
      'black-hole',
      'dimensional-rift',
      'reality-shatter',
      'cyber-glitch',
      'ember-burn',
      'liquid-mercury',
    ] as const) {
      await page.getByLabel('Effect', { exact: true }).selectOption(effectId);
      await expect.poll(async () => (await metrics(page)).state).toBe('paused');
      for (let i = 0; i < 6; i++) {
        await page.getByRole('button', { name: 'Replay', exact: true }).click();
        if (i % 2 === 0) {
          await expect.poll(async () => (await metrics(page)).state).toBe('playing');
          await page.getByRole('button', { name: 'Cancel', exact: true }).click();
        } else {
          await expect.poll(async () => (await metrics(page)).state).toBe('completed');
        }
        await expect.poll(async () => (await metrics(page)).resources.live).toBe(0);
        const final = await metrics(page);
        expect(final.resources.bytes).toBe(0);
        expect(final.resources.created).toBe(final.resources.disposed);
        expect(final.resources.errors).toBe(0);
      }
    }
    await expect(page.locator('canvas[data-engine-output]')).toHaveCount(0);
  });
});

test.describe('Phase 3 flagship effects in Chrome extension (native X11)', () => {
  test.skip(
    !native,
    'Run PORTALFX_NATIVE_UI=1 pnpm test:e2e to verify real Chrome extension playback.',
  );

  test('each flagship effect runs in real Chrome via activeTab shortcut without stuck overlay', async () => {
    test.setTimeout(120_000);
    const harness = await launchExtension();
    const { context, worker, diagnostics } = harness;
    try {
      const page = await context.newPage();
      await page.goto('http://localhost:4173');
      for (const effectId of [
        'black-hole',
        'dimensional-rift',
        'reality-shatter',
        'cyber-glitch',
        'ember-burn',
        'liquid-mercury',
      ] as const) {
        await worker.evaluate(async (id) => {
          const { preferences } = await chrome.storage.local.get('preferences');
          await chrome.storage.local.set({
            preferences: {
              ...(preferences && typeof preferences === 'object' ? preferences : {}),
              schemaVersion: 2,
              enabled: true,
              mode: 'explicit',
              defaultEffect: id,
              quality: 'low',
              durationMs: 550,
              captureEnabled: true,
              respectReducedMotion: true,
              sound: { enabled: false, volume: 0.25 },
              arrivalOrigins: [],
              siteRules: [],
              effectParameters: {},
            },
          });
        }, effectId);
        await page.bringToFront();
        await nativeFocus(page);
        nativeKeys('ctrl+shift+y');
        await expect(page.locator(`[data-portalfx-overlay="${effectId}"]`)).toHaveCount(1);
        await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
        const result = await diagnostics();
        expect(result.outcome).toBe('completed');
        expect(result.capture).toBe('snapshot');
        expect(result.decodeMs).toBeGreaterThan(0);
      }
    } finally {
      await context.close();
    }
  });
});
