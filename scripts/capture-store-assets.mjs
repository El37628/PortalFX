import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { PNG } from 'pngjs';
import { releaseInfo, extensionDirectory } from './lib/release.mjs';
import { phaseArtifacts } from './evidence.mjs';

const { version } = await releaseInfo();
const directory = path.resolve(`assets/release/${version}`);
await mkdir(directory, { recursive: true });
const chromePath = process.env.PORTALFX_CHROME_PATH;
const context = await chromium.launchPersistentContext('', {
  ...(chromePath
    ? { executablePath: chromePath, ignoreDefaultArgs: ['--disable-extensions'] }
    : { channel: 'chromium' }),
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [
    `--disable-extensions-except=${extensionDirectory}`,
    `--load-extension=${extensionDirectory}`,
  ],
});
const inventory = [];
async function record(name, purpose) {
  const bytes = await readFile(path.join(directory, name));
  const png = name.endsWith('.png') ? PNG.sync.read(bytes) : undefined;
  inventory.push({
    name,
    purpose,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    ...(png ? { width: png.width, height: png.height } : {}),
  });
}
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  await page.goto(worker.url().replace('background.js', 'options.html'));
  await expect(page.getByRole('heading', { name: 'PortalFX Studio', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss guide', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dismiss guide', exact: true })).toHaveCount(0);
  async function screenshot(name, purpose) {
    // Store screenshots have no alpha; pixels are otherwise the direct built UI capture.
    const pixels = PNG.sync.read(await page.screenshot());
    await writeFile(path.join(directory, name), PNG.sync.write(pixels, { colorType: 2 }));
    await record(name, purpose);
  }
  await screenshot('01-studio.png', 'Actual built Studio gallery; synthetic source only');
  const effects = [
    ['Black Hole', 'black-hole'],
    ['Dimensional Rift', 'dimensional-rift'],
    ['Reality Shatter', 'reality-shatter'],
  ];
  for (const [index, [label, id]] of effects.entries()) {
    await page.getByRole('button', { name: new RegExp(label) }).click();
    const start = page.getByRole('button', { name: 'Launch live preview', exact: true });
    if (await start.count()) await start.click();
    await expect(page.getByLabel('Live WebGL effect preview.')).toBeVisible();
    await expect(page.getByText('Live WebGL (paused)', { exact: true })).toBeVisible();
    // Set an explicit deterministic representative timeline position in the real Studio control.
    const timeline = page.locator('#preview-scrubber');
    await timeline.press('Home');
    for (let step = 0; step < 55; step++) await timeline.press('ArrowRight');
    await expect(timeline).toHaveValue('55');
    await page.locator('#studio-preview-section').scrollIntoViewIfNeeded();
    await screenshot(
      `0${index + 2}-${id}.png`,
      `Actual built ${label} Studio preview at 55%, not a captured website or hardware FPS demonstration`,
    );
    await page.getByRole('button', { name: 'Return to static canvas', exact: true }).click();
  }
  await page.locator('#studio-permissions-section').scrollIntoViewIfNeeded();
  await screenshot(
    '05-site-controls.png',
    'Actual exact-origin permission controls; no origin grant is fabricated',
  );

  const art = await readFile('assets/extension-icon.svg');
  for (const [name, width, height, purpose] of [
    [
      'store-logo-300.png',
      300,
      300,
      'Original vector-derived 300x300 store logo for Microsoft Edge Add-ons; not an effect screenshot',
    ],
    [
      'promo-small.png',
      440,
      280,
      'Original vector-derived promotional artwork; not an effect screenshot',
    ],
    [
      'promo-marquee.png',
      1400,
      560,
      'Original vector-derived promotional artwork; not an effect screenshot',
    ],
  ]) {
    const promo = await context.newPage();
    await promo.setViewportSize({ width, height });
    const iconScale = width === height ? 0.82 : 0.95;
    await promo.setContent(
      `<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}body{display:grid;place-items:center;background:radial-gradient(ellipse at 50% 50%,#23594e,#0b1b22 72%)}img{width:${Math.round(height * iconScale)}px;height:${Math.round(height * iconScale)}px;filter:drop-shadow(0 12px 24px #0006)}body:before,body:after{content:'';position:absolute;inset:14%;border:1px solid #72e5bc30;border-radius:50%;transform:rotate(-26deg)scaleX(1.4)}body:after{inset:6%;opacity:.5;transform:rotate(26deg)scaleX(1.2)}</style><img alt="PortalFX" src="data:image/svg+xml;base64,${art.toString('base64')}">`,
    );
    await promo.locator('img').evaluate((img) => img.decode());
    await writeFile(path.join(directory, name), await promo.screenshot());
    await record(name, purpose);
    await promo.close();
  }
  await copyFile(
    path.join(phaseArtifacts, 'synthetic-handoff.webm'),
    path.join(directory, 'explicit-handoff.webm'),
  );
  await record(
    'explicit-handoff.webm',
    'Unretimed native Chrome explicit-link/approved-arrival recording on original localhost fixtures; generated by phase-end native tests',
  );
  await writeFile(
    path.join(directory, 'provenance.json'),
    JSON.stringify(
      {
        version,
        browser: context.browser()?.version(),
        status: 'local candidate; publisher review and external release gates pending',
        screenshots:
          '1280x800 full-bleed direct built Studio UI; original synthetic content; no external assets or private browsing imagery',
        demo: 'Native test recording, no playback speed edits; software/browser scheduling is not hardware certification',
        files: inventory,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(JSON.stringify({ directory, files: inventory }, null, 2));
} finally {
  await context.close();
}
