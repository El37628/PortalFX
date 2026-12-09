import { expect, test } from '@playwright/test';
import { launchExtension } from './support/extension';

test('Studio preserves migrated preferences, saves selection and can disable pixel capture', async () => {
  const { context, worker, optionsUrl } = await launchExtension();
  try {
    await worker.evaluate(() =>
      chrome.storage.local.set({
        preferences: { schemaVersion: 1, enabled: false, arrivalOrigins: [] },
      }),
    );
    const page = await context.newPage();
    await page.goto(optionsUrl);
    await expect(page.getByRole('heading', { name: 'PortalFX Studio' })).toBeVisible();
    await expect(page.locator('#enabled')).toBeEnabled();
    await expect(page.locator('#enabled')).not.toBeChecked();
    await page.getByRole('button', { name: /Black Hole/ }).click();
    await expect(page.getByRole('button', { name: /Black Hole/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByLabel('Use page pixels').uncheck();
    await expect
      .poll(() =>
        worker.evaluate(async () => (await chrome.storage.local.get('preferences')).preferences),
      )
      .toMatchObject({
        schemaVersion: 3,
        enabled: false,
        defaultEffect: 'black-hole',
        captureEnabled: false,
      });
    await page.reload();
    await expect(page.getByRole('button', { name: /Black Hole/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel('Use page pixels')).not.toBeChecked();
    const sample = page.getByLabel('Original synthetic sample page. No real browsing data.');
    const light = await sample.screenshot();
    await page.getByLabel('Fixture theme').selectOption('dark');
    expect((await sample.screenshot()).equals(light)).toBe(false);
    await expect(page.getByText('Static synthetic source.', { exact: false })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('popup loads stored enabled state and exposes its local Studio action', async () => {
  const { context, worker } = await launchExtension();
  try {
    const page = await context.newPage();
    await page.goto(worker.url().replace('/background.js', '/popup.html'));
    await expect(page.getByRole('button', { name: /Play on this page/ })).toBeEnabled();
    await page.getByLabel('Enable explicit effects').uncheck();
    await expect(page.getByRole('button', { name: /Play on this page/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Open Studio' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('standalone playground renders its actual WebGL texture and responds to source controls without remote requests', async ({
  page,
}) => {
  const unexpected: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4175/') && !request.url().startsWith('data:'))
      unexpected.push(request.url());
  });
  await page.goto('http://127.0.0.1:4175');
  const canvas = page.getByLabel('WebGL synthetic page texture');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Static render');
  const first = await canvas.screenshot(); // Explicit synthetic fixture only.
  await page.getByLabel('Theme', { exact: true }).selectOption('dark');
  await expect(page.getByRole('status')).toContainText('Static render');
  const dark = await canvas.screenshot();
  expect(dark.equals(first)).toBe(false);
  await page.getByLabel('Deterministic seed').fill('123');
  await page.getByRole('button', { name: 'Reset source' }).click();
  await expect(page.getByLabel('Deterministic seed')).toHaveValue('159');
  await expect(page.getByLabel('Theme', { exact: true })).toHaveValue('light');
  await page.setViewportSize({ width: 430, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(unexpected).toEqual([]);
});
