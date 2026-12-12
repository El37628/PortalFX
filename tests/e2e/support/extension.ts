import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  chromium,
  expect,
  type BrowserContextOptions,
  type Page,
  type Worker,
} from '@playwright/test';

export const native = process.env.PORTALFX_NATIVE_UI === '1';
const build = path.resolve('apps/extension/.output/chrome-mv3');

export function nativeKeys(...keys: string[]) {
  execFileSync('xdotool', ['key', '--clearmodifiers', ...keys]);
}

export async function openDetails(page: Page, testId: string): Promise<void> {
  const details = page.getByTestId(testId);
  const isOpen = await details.evaluate((el) => (el as HTMLDetailsElement).open);
  if (!isOpen) await details.locator('> summary').click();
}

export async function nativeFocus(page: Page) {
  await page.bringToFront();
  const title = await page.title();
  const marker = `PortalFX-native-${crypto.randomUUID()}`;
  await page.evaluate((value) => {
    document.title = value;
  }, marker);
  let windows: string[] = [];
  await expect
    .poll(() => {
      try {
        windows = execFileSync('xdotool', ['search', '--onlyvisible', '--name', marker], {
          encoding: 'utf8',
        })
          .trim()
          .split('\n');
      } catch {
        windows = [];
      }
      return windows.length;
    })
    .toBe(1);
  const windowId = windows[0]!;
  if (process.env.PORTALFX_VIRTUAL_DISPLAY !== '1')
    execFileSync('xdotool', ['windowactivate', '--sync', windowId]);
  execFileSync('xdotool', ['windowfocus', '--sync', windowId]);
  // A pointer left over the future popup can override keyboard menu selection
  // when the window manager delivers its delayed hover event.
  execFileSync('xdotool', ['mousemove', '--window', windowId, '10', '10']);
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
  await page.evaluate((value) => {
    document.title = value;
  }, title);
  await page.waitForTimeout(150);
  return windowId;
}

export async function launchExtension(
  options: BrowserContextOptions & {
    bfcache?: boolean;
    buildPath?: string;
    profilePath?: string;
  } = {},
) {
  const chromePath = process.env.PORTALFX_CHROME_PATH;
  const { bfcache, buildPath = build, profilePath = '', ...contextOptions } = options;
  const ignored = [
    ...(chromePath ? ['--disable-extensions'] : []),
    ...(bfcache ? ['--disable-back-forward-cache'] : []),
  ];
  const context = await chromium.launchPersistentContext(profilePath, {
    ...contextOptions,
    ...(chromePath ? { executablePath: chromePath } : { channel: 'chromium' }),
    ...(ignored.length ? { ignoreDefaultArgs: ignored } : {}),
    headless: !native,
    args: [
      `--disable-extensions-except=${buildPath}`,
      `--load-extension=${buildPath}`,
      ...(native ? ['--ozone-platform=x11'] : []),
    ],
  });
  let worker: Worker;
  try {
    worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent('serviceworker', { timeout: 10_000 }));
  } catch (error) {
    await context.close();
    throw error;
  }
  const optionsUrl = worker.url().replace('/background.js', '/options.html');
  await expect
    .poll(() =>
      worker.evaluate(async () => {
        try {
          return (await chrome.storage.session.get(null)) !== undefined;
        } catch {
          return false;
        }
      }),
    )
    .toBe(true);
  async function diagnostics() {
    const page = await context.newPage();
    await page.goto(optionsUrl);
    await expect(page.locator('#enabled')).toBeEnabled();
    await openDetails(page, 'advanced-settings-details');
    await page.getByRole('button', { name: 'Refresh diagnostics' }).click();
    await expect(page.locator('#enabled')).toBeEnabled();
    const text = await page.locator('#diagnostics').textContent();
    await page.close();
    return JSON.parse(text ?? '{}') as Record<string, unknown>;
  }
  async function grantArrival(page: Page, origin: string) {
    await page.goto(optionsUrl);
    await openDetails(page, 'advanced-settings-details');
    await nativeFocus(page);
    await page.locator('#origin').fill(origin);
    await page.getByRole('button', { name: 'Allow arrival', exact: true }).click();
    await page.waitForTimeout(1100);
    nativeKeys('Tab', 'Return');
    await expect(page.locator('#status')).toContainText('Arrival enabled');
  }
  async function grantLeftClick(page: Page, origin: string) {
    await page.goto(optionsUrl);
    await expect(page.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
    await page.getByLabel('Enable left-click effects', { exact: true }).check();
    await expect(page.getByLabel('Enable left-click effects', { exact: true })).toBeEnabled();
    await openDetails(page, 'left-click-origins-details');
    await nativeFocus(page);
    await page.getByRole('textbox', { name: 'Left-click origin', exact: true }).fill(origin);
    await page.getByRole('button', { name: 'Allow left-click site', exact: true }).click();
    await page.waitForTimeout(1100);
    nativeKeys('Tab', 'Return');
    await expect(
      page.getByRole('status').filter({ hasText: 'Left-click site approved:' }),
    ).toBeVisible();
  }
  return { context, worker, optionsUrl, diagnostics, grantArrival, grantLeftClick };
}

export type ExtensionHarness = Awaited<ReturnType<typeof launchExtension>>;
