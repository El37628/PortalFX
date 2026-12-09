import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { PNG } from 'pngjs';
import {
  chromium,
  expect,
  type BrowserContextOptions,
  type Page,
  type Worker,
  type Locator,
} from '@playwright/test';

export const native = process.env.PORTALFX_NATIVE_UI === '1';
const build = path.resolve('apps/extension/.output/chrome-mv3');

export function nativeKeys(...keys: string[]) {
  execFileSync('xdotool', ['key', '--clearmodifiers', ...keys]);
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
          await chrome.contextMenus.update('portalfx-open-here', { enabled: true });
          return true;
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
    await page.getByRole('button', { name: 'Refresh diagnostics' }).click();
    await expect(page.locator('#enabled')).toBeEnabled();
    const text = await page.locator('#diagnostics').textContent();
    await page.close();
    return JSON.parse(text ?? '{}') as Record<string, unknown>;
  }
  async function grantArrival(page: Page, origin: string) {
    await page.goto(optionsUrl);
    await nativeFocus(page);
    await page.locator('#origin').fill(origin);
    await page.getByRole('button', { name: 'Allow arrival', exact: true }).click();
    await page.waitForTimeout(1100);
    nativeKeys('Tab', 'Return');
    await expect(page.locator('#status')).toContainText('Arrival enabled');
  }
  async function navigateWithMenu(
    page: Page,
    selector: string | Locator = '#ordinary',
    mouse = false,
  ) {
    const windowId = await nativeFocus(page);
    await worker.evaluate(() => {
      const root = globalThis as typeof globalThis & { nativeMenuClicked?: boolean };
      root.nativeMenuClicked = false;
      const listener: Parameters<typeof chrome.contextMenus.onClicked.addListener>[0] = (info) => {
        if (info.menuItemId !== 'portalfx-open-here') return;
        root.nativeMenuClicked = true;
        chrome.contextMenus.onClicked.removeListener(listener);
      };
      chrome.contextMenus.onClicked.addListener(listener);
    });
    const link = typeof selector === 'string' ? page.locator(selector) : selector;
    if (mouse) await link.click({ button: 'right' });
    else {
      await link.focus();
      nativeKeys('shift+F10');
    }
    await page.waitForTimeout(500);
    // X11 menus are separate native windows, outside the page's DOM. Select the
    // sole popup belonging to this Chrome connection, then click its PortalFX
    // row (immediately above Inspect). Never retry an uncertain menu action.
    const connection = Number(windowId) >>> 21;
    const tree = execFileSync('xwininfo', ['-root', '-children'], { encoding: 'utf8' });
    const ids = [...new Set(tree.match(/0x[0-9a-f]+/gi) ?? [])].filter(
      (id) => Number(id) >>> 21 === connection && Number(id) !== Number(windowId),
    );
    const popups = ids.flatMap((id) => {
      const stats = execFileSync('xwininfo', ['-id', id, '-stats'], { encoding: 'utf8' });
      if (
        !stats.includes('Override Redirect State: yes') ||
        !stats.includes('Map State: IsViewable')
      )
        return [];
      const width = Number(stats.match(/Width: (\d+)/)?.[1]),
        height = Number(stats.match(/Height: (\d+)/)?.[1]);
      return width >= 200 && width < 900 && height >= 150 && height < 1000
        ? [{ id, width, height }]
        : [];
    });
    if (popups.length !== 1) throw new Error('Chrome context menu is not uniquely identifiable');
    const popup = popups[0]!;
    // Native shadows vary by compositor. Find the two separator rules enclosing
    // the extension item from this synthetic menu, without persisting its image.
    const menu = PNG.sync.read(execFileSync('import', ['-window', popup.id, 'png:-']));
    const rules: number[] = [];
    for (let y = 0; y < menu.height; y++) {
      const rule = [0.2, 0.35, 0.5, 0.65, 0.8].every((position) => {
        const pixel = (y * menu.width + Math.floor(position * menu.width)) * 4;
        const red = menu.data[pixel]!,
          green = menu.data[pixel + 1]!,
          blue = menu.data[pixel + 2]!;
        return red > 130 && blue - red > 12 && green - red > 5;
      });
      if (rule && (rules.length === 0 || y - rules[rules.length - 1]! > 2)) rules.push(y);
    }
    if (rules.length < 2)
      throw new Error('Unsupported native menu theme; no uncertain item is clicked');
    const itemY = (rules[rules.length - 1]! + rules[rules.length - 2]!) / 2;
    execFileSync('xdotool', [
      'mousemove',
      '--window',
      popup.id,
      String(Math.round(popup.width / 2)),
      String(Math.round(itemY)),
    ]);
    await page.waitForTimeout(50);
    execFileSync('xdotool', ['click', '1']);
    await expect
      .poll(
        () =>
          worker.evaluate(
            () =>
              (globalThis as typeof globalThis & { nativeMenuClicked?: boolean }).nativeMenuClicked,
          ),
        {
          message:
            'The real PortalFX context-menu item must fire before asserting extension navigation',
        },
      )
      .toBe(true);
  }
  return { context, worker, optionsUrl, diagnostics, grantArrival, navigateWithMenu };
}

export type ExtensionHarness = Awaited<ReturnType<typeof launchExtension>>;
