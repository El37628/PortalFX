import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const source = await readFile('docs/PRIVACY_POLICY.md', 'utf8');
const escape = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (text) =>
  escape(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
// The policy deliberately uses just headings, paragraphs and unordered lists.
// Escape text before formatting; no imported HTML or general markdown execution.
let list = false;
const body = [];
for (const block of source.trim().split(/\n\s*\n/)) {
  const lines = block.split('\n');
  if (list) {
    body.push('</ul>');
    list = false;
  }
  if (/^#{1,3} /.test(block)) {
    const [, hashes, title] = block.match(/^(#{1,3}) (.*)$/) ?? [];
    if (!title) throw new Error('Unsupported privacy heading');
    body.push(`<h${hashes.length}>${inline(title)}</h${hashes.length}>`);
  } else if (lines.every((line) => line.startsWith('- '))) {
    body.push('<ul>');
    list = true;
    body.push(...lines.map((line) => `<li>${inline(line.slice(2))}</li>`));
  } else body.push(`<p>${inline(lines.join(' '))}</p>`);
}
if (list) body.push('</ul>');
const digest = createHash('sha256').update(source).digest('hex');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="policy-source-sha256" content="${digest}"><title>PortalFX privacy policy</title><style>
:root{color-scheme:light dark;font:16px/1.7 system-ui,sans-serif}body{margin:0;background:#0d191c;color:#e3eee8}main{max-width:760px;margin:auto;padding:48px 24px 80px}h1{font-size:2.25rem;line-height:1.15;letter-spacing:-.04em}h2{margin-top:2.1em;font-size:1.2rem;color:#a9e8cd}li{margin:.7em 0}code{font-size:.88em;overflow-wrap:anywhere}p{color:#c6d8d1}@media(prefers-color-scheme:light){body{background:#f6f8f3;color:#132d28}p{color:#304a42}h2{color:#165c46}}
</style></head><body><main>${body.join('\n')}</main></body></html>\n`;
await mkdir('site', { recursive: true });
await writeFile('site/privacy.html', html);
await writeFile('site/index.html', html);
await writeFile('site/.nojekyll', '');
await writeFile('apps/extension/public/privacy.html', html);
console.log('Built bundled and publishable static privacy pages from the canonical policy.');
