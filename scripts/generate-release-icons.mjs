import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Source artwork is original SVG. Rasterization is a local asset-authoring step,
// not an extension dependency, page capture or runtime service.
const svg = await readFile('assets/extension-icon.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await mkdir('apps/extension/public/icons', { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${svg}`,
    );
    await writeFile(
      `apps/extension/public/icons/${size}.png`,
      await page.screenshot({ omitBackground: true }),
    );
  }
} finally {
  await browser.close();
}
console.log('Original SVG exported to 16/32/48/128px PNG icons.');
