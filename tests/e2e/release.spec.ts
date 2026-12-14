import { mkdtemp, readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, test, type Worker } from '@playwright/test';
import { readZipEntries } from '../../scripts/lib/zip.mjs';
import { launchExtension, native, nativeFocus, nativeKeys } from './support/extension';
import { phaseArtifacts } from './support/evidence';

const output = path.resolve('apps/extension/.output');
async function candidateArchive(target: 'chrome' | 'edge' = 'chrome') {
  const manifest = JSON.parse(
    await readFile(path.join(output, `${target}-mv3/manifest.json`), 'utf8'),
  ) as chrome.runtime.Manifest;
  return path.join(output, `portalfx-${manifest.version_name ?? manifest.version}-${target}.zip`);
}
async function extract(archive: string, directory: string) {
  for (const [name, content] of readZipEntries(await readFile(archive))) {
    await mkdir(path.dirname(path.join(directory, name)), { recursive: true });
    await writeFile(path.join(directory, name), content);
  }
}

test('release ZIP installs in a fresh Chrome profile with offline privacy, icons and no origin grants', async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'portalfx-install-'));
  await extract(await candidateArchive(), temporary);
  const harness = await launchExtension({ buildPath: temporary });
  try {
    const manifest = await harness.worker.evaluate(() => chrome.runtime.getManifest());
    expect(manifest).toMatchObject({
      version: '1.3.0',
      icons: { '128': 'icons/128.png' },
    });
    expect(manifest.version_name).toBeUndefined();
    expect(
      (await harness.worker.evaluate(() => chrome.permissions.getAll())).origins ?? [],
    ).toEqual([]);
    const page = await harness.context.newPage();
    await page.goto(harness.optionsUrl);
    await expect(page.getByRole('heading', { name: 'PortalFX Studio', exact: true })).toBeVisible();
    const policy = await harness.context.newPage();
    await policy.goto(harness.optionsUrl.replace('options.html', 'privacy.html'));
    await expect(
      policy.getByRole('heading', { name: 'PortalFX Privacy Policy', exact: true }),
    ).toBeVisible();
    await expect(policy.locator('body')).toContainText('Control and Deletion');
  } finally {
    await harness.context.close();
    await rm(temporary, { recursive: true, force: true });
  }
});

test('Edge release ZIP installs cleanly with offline privacy, icons and no origin grants', async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'portalfx-edge-install-'));
  await extract(await candidateArchive('edge'), temporary);
  const harness = await launchExtension({ buildPath: temporary });
  try {
    const manifest = await harness.worker.evaluate(() => chrome.runtime.getManifest());
    expect(manifest).toMatchObject({
      manifest_version: 3,
      version: '1.3.0',
      icons: { '128': 'icons/128.png' },
    });
    expect(manifest.version_name).toBeUndefined();
    expect(
      (await harness.worker.evaluate(() => chrome.permissions.getAll())).origins ?? [],
    ).toEqual([]);
    const page = await harness.context.newPage();
    await page.goto(harness.optionsUrl);
    await expect(page.getByRole('heading', { name: 'PortalFX Studio', exact: true })).toBeVisible();
    const policy = await harness.context.newPage();
    await policy.goto(harness.optionsUrl.replace('options.html', 'privacy.html'));
    await expect(
      policy.getByRole('heading', { name: 'PortalFX Privacy Policy', exact: true }),
    ).toBeVisible();
  } finally {
    await harness.context.close();
    await rm(temporary, { recursive: true, force: true });
  }
});

test('actual 0.0.1 package upgrades in place to the candidate and preserves disabled preferences', async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'portalfx-upgrade-'));
  const buildPath = path.join(temporary, 'extension'),
    profilePath = path.join(temporary, 'profile');
  await extract('docs/phase-reports/artifacts/phase-7/upgrade-baseline-0.0.1.zip', buildPath);
  let harness = await launchExtension({ buildPath, profilePath });
  try {
    expect(await harness.worker.evaluate(() => chrome.runtime.getManifest().version)).toBe('0.0.1');
    const id = await harness.worker.evaluate(() => chrome.runtime.id);
    // Seed a legacy profile payload; browser lifecycle and both extension packages are real.
    await harness.worker.evaluate(() =>
      chrome.storage.local.set({
        preferences: {
          schemaVersion: 2,
          mode: 'explicit',
          enabled: false,
          captureEnabled: false,
          respectReducedMotion: true,
          defaultEffect: 'reality-shatter',
          quality: 'low',
          durationMs: 650,
          sound: { enabled: false, volume: 0.1 },
          arrivalOrigins: [],
          siteRules: [{ origin: 'http://localhost:4173', excluded: true }],
          effectParameters: {},
        },
      }),
    );
    // Flush Chrome-owned profile storage, replace the package at its stable
    // path, then reopen the same profile. Do not copy/translate storage files.
    await harness.context.close();
    await rm(buildPath, { recursive: true });
    await extract(await candidateArchive(), buildPath);
    harness = await launchExtension({ buildPath, profilePath });
    // Unpacked file replacement alone can retain Chrome's cached worker code.
    // Exercise Chrome's real reload lifecycle, as required by the install guide.
    const manager = await harness.context.newPage();
    await manager.goto('chrome://extensions');
    const devMode = manager.locator('extensions-toolbar #devMode');
    if ((await devMode.getAttribute('aria-pressed')) !== 'true') await devMode.click();
    const replacement = harness.context.waitForEvent('serviceworker');
    await manager.locator(`extensions-item[id="${id}"] #dev-reload-button`).click();
    const page = await harness.context.newPage();
    await page.goto(harness.optionsUrl);
    const updated = await replacement;
    await expect
      .poll(() => updated.evaluate(() => chrome.runtime.getManifest().version))
      .toBe('1.3.0');
    expect(await updated.evaluate(() => chrome.runtime.id)).toBe(id);
    await expect(page.locator('#enabled')).toBeEnabled();
    await expect(page.locator('#enabled')).not.toBeChecked();
    // Trigger a normal settings write to verify the migrated profile persists.
    await page.getByLabel('Studio / base duration', { exact: true }).press('ArrowRight');
    await expect
      .poll(() =>
        updated.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences),
      )
      .toMatchObject({
        schemaVersion: 4,
        enabled: false,
        captureEnabled: false,
        defaultEffect: 'reality-shatter',
        quality: 'low',
        siteRules: [{ origin: 'http://localhost:4173', excluded: true }],
      });
    expect((await updated.evaluate(() => chrome.permissions.getAll())).origins ?? []).toEqual([]);
  } finally {
    await harness.context.close();
    await rm(temporary, { recursive: true, force: true });
  }
});

test('native Chrome extension disable/re-enable preserves preferences and uninstall leaves ordinary browsing', async () => {
  test.skip(
    !native,
    'Native Chrome extension management UI is required; no management permission added.',
  );
  const { context, worker, optionsUrl } = await launchExtension();
  let current: Worker = worker;
  try {
    const options = await context.newPage();
    await options.goto(optionsUrl);
    await expect(options.locator('#enabled')).toBeEnabled();
    await options.locator('#enabled').uncheck();
    await expect
      .poll(() =>
        worker.evaluate(
          async () =>
            (
              (await chrome.storage.local.get('preferences')).preferences as
                { enabled?: boolean } | undefined
            )?.enabled,
        ),
      )
      .toBe(false);
    const id = await worker.evaluate(() => chrome.runtime.id);
    const manager = await context.newPage();
    await manager.goto('chrome://extensions');
    await nativeFocus(manager);
    const card = manager.locator(`extensions-item[id="${id}"]`);
    await card.locator('#enableToggle').click();
    await expect
      .poll(
        () =>
          context
            .serviceWorkers()
            .filter((item) => item.url().startsWith(`chrome-extension://${id}/`)).length,
      )
      .toBe(0);
    const restarted = context.waitForEvent('serviceworker');
    await card.locator('#enableToggle').click();
    const wake = await context.newPage();
    await wake.goto(optionsUrl);
    current = await restarted;
    await expect
      .poll(() =>
        current.evaluate(
          async () =>
            (
              (await chrome.storage.local.get('preferences')).preferences as
                { enabled?: boolean } | undefined
            )?.enabled,
        ),
      )
      .toBe(false);
    await wake.close();
    await nativeFocus(manager);
    await card.locator('#removeButton').click();
    await manager.waitForTimeout(500);
    if (process.env.PORTALFX_PHASE0_GATE === '1') {
      await mkdir(phaseArtifacts, { recursive: true });
      // Isolated Xvfb contains only this test's Chrome management UI. Never
      // enable root-window capture against a shared desktop.
      if (process.env.PORTALFX_VIRTUAL_DISPLAY === '1')
        execFileSync('import', [
          '-window',
          'root',
          path.join(phaseArtifacts, 'synthetic-uninstall-dialog.png'),
        ]);
    }
    nativeKeys('Return');
    await expect(card).toHaveCount(0);
    await expect
      .poll(
        () =>
          context
            .serviceWorkers()
            .filter((item) => item.url().startsWith(`chrome-extension://${id}/`)).length,
      )
      .toBe(0);
    const page = await context.newPage();
    await page.goto('http://localhost:4173');
    await page.locator('#ordinary').click();
    await expect(page).toHaveURL('http://localhost:4174/destination');
    await expect(page.locator('[data-portalfx-overlay]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
