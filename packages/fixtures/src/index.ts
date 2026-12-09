import { seededRandom } from '@portalfx/core';
export type FixtureTheme = 'light' | 'dark';
export const fixtureSeed = 159;

/** Original synthetic content; never reads the host page, fonts or network. */
export function drawSyntheticPage(
  canvas: HTMLCanvasElement,
  theme: FixtureTheme,
  seed = fixtureSeed,
): void {
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const dark = theme === 'dark';
  const random = seededRandom(seed);
  ctx.fillStyle = dark ? '#142032' : '#f2f0e9';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = dark ? '#e6ece8' : '#172a34';
  ctx.font = 'bold 22px system-ui';
  ctx.fillText('PORTALFX / FIELD NOTES', 58, 66);
  ctx.font = '14px system-ui';
  ctx.fillText('SYNTHETIC TEXTURE · NO BROWSING DATA', 790, 66);
  ctx.strokeStyle = dark ? '#405363' : '#bfcac1';
  ctx.beginPath();
  ctx.moveTo(58, 90);
  ctx.lineTo(1222, 90);
  ctx.stroke();
  ctx.font = '16px system-ui';
  ctx.fillText('COLLECTION 001 — AN EXERCISE IN LIGHT', 58, 146);
  ctx.font = 'bold 62px system-ui';
  ctx.fillText('The shape of elsewhere.', 58, 228);
  ctx.font = '20px system-ui';
  ctx.fillText('An original sample page for texture, color and motion experiments.', 58, 280);
  const colors = ['#d1a06d', '#8b9db6', '#87b5a5'];
  for (let i = 0; i < colors.length; i++) {
    const x = 58 + i * 397;
    ctx.fillStyle = colors[i]!;
    ctx.fillRect(x, 326, 370, 230);
    ctx.fillStyle = '#203341';
    ctx.beginPath();
    ctx.arc(x + 185, 438, 60 + random() * 14 - i * 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5f0e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x + 185, 438, 100, 30 + i * 10, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = dark ? '#e6ece8' : '#172a34';
    ctx.font = 'bold 18px system-ui';
    ctx.fillText(['01 / AMBER', '02 / SLATE', '03 / JADE'][i]!, x, 595);
    ctx.font = '16px system-ui';
    ctx.fillText('Authored locally. Ready for a new perspective.', x, 625);
  }
  ctx.font = '14px system-ui';
  ctx.fillText('TOP ↑   LEFT ←   UV ALIGNMENT', 58, 687);
  ctx.fillText(`1280 × 720 / FIXTURE ${seed}`, 960, 687);
}
