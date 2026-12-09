import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const directory = path.resolve('apps/playground/dist');
const html = await readFile(path.join(directory, 'index.html'), 'utf8');
assert.ok(
  !/<(?:script|link)[^>]+(?:src|href)=["']https?:/i.test(html),
  'No remote runtime scripts/styles',
);
assert.ok(!html.includes('@vite/client'), 'No development client in playground build');
for (const file of await readdir(path.join(directory, 'assets'))) {
  if (!file.endsWith('.js')) continue;
  const source = await readFile(path.join(directory, 'assets', file), 'utf8');
  assert.ok(
    !/chrome\.tabs|chrome\.runtime|captureVisibleTab|sendMessage\(/.test(source),
    'Playground must not depend on extension APIs',
  );
  assert.ok(
    !/\beval\s*\(|new\s+Function\s*\(|import\s*\(\s*['"]https?:/.test(source),
    'No evaluated or remote executable code',
  );
}
console.log(
  'Playground production audit passed: local runtime, no browser integration dependency.',
);
