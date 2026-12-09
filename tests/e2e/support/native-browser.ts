import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium, type Browser, type BrowserContext } from '@playwright/test';

/** Real tab visibility without Playwright's default forced-focus emulation. */
export async function withNativeBrowser(check: (context: BrowserContext) => Promise<void>) {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'portalfx-native-visibility-'));
  const chrome = spawn(
    process.env.PORTALFX_CHROME_PATH ?? chromium.executablePath(),
    [
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-extensions',
      '--enable-unsafe-swiftshader', // Software WebGL on the isolated Xvfb display.
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--ozone-platform=x11',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let launchError: Error | undefined;
  chrome.once('error', (error) => {
    launchError = error;
  });
  let browser: Browser | undefined;
  try {
    let port: string | undefined;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (launchError) throw launchError;
      if (chrome.exitCode !== null) throw new Error('Native visibility browser exited early');
      port = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')
        .then((value) => value.split('\n')[0])
        .catch(() => undefined);
      if (port) break;
      await pause(50);
    }
    if (!port || !/^\d+$/.test(port)) throw new Error('Native browser startup deadline');
    // noDefaults applies to the default context of a CDP connection. A second
    // session cannot undo forced focus already enabled by Playwright's launcher.
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { noDefaults: true });
    const context = browser.contexts()[0];
    if (!context) throw new Error('No native browser context');
    await check(context);
  } finally {
    try {
      await browser?.close();
    } finally {
      chrome.kill();
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
}
