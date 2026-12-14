import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { parseReleaseTarget, targetExtensionDirectory } from './lib/release.mjs';

const target = parseReleaseTarget();
const output = targetExtensionDirectory(target);
const manifest = JSON.parse(await readFile(path.join(output, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
const metadata = JSON.parse(await readFile('apps/extension/package.json', 'utf8'));
assert.equal(manifest.version, metadata.version);
assert.equal(manifest.version_name, undefined);
for (const size of [16, 32, 48, 128]) {
  assert.equal(manifest.icons?.[size], `icons/${size}.png`);
  const icon = PNG.sync.read(await readFile(path.join(output, manifest.icons[size])));
  assert.equal(icon.width, size);
  assert.equal(icon.height, size);
}
assert.equal(
  await readFile(path.join(output, 'LICENSE.txt'), 'utf8'),
  await readFile('LICENSE', 'utf8'),
);
assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
assert.ok(!manifest.host_permissions?.length, 'No install-time host access');
assert.ok(
  !manifest.content_scripts?.length,
  'Content scripts must only be injected or explicitly registered',
);
assert.ok(!manifest.web_accessible_resources?.length, 'No page-accessible code or pixel resources');
assert.equal(manifest.incognito, 'not_allowed');
assert.equal(
  manifest.content_security_policy.extension_pages,
  "script-src 'self'; object-src 'self';",
);
assert.ok(!manifest.externally_connectable);
assert.equal(manifest.action.default_popup, 'popup.html', 'Toolbar opens the local popup');
assert.equal(manifest.options_ui.open_in_tab, true, 'Studio opens in its own tab');
assert.ok(
  manifest.commands['play-current-page'],
  'A separate explicit shortcut preserves activeTab invocation',
);
const sizes = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else {
      const bytes = (await stat(file)).size;
      sizes.push({ file: path.relative(output, file), bytes });
      if (file.endsWith('.js')) {
        const source = await readFile(file, 'utf8');
        assert.ok(
          !/\beval\s*\(|new\s+Function\s*\(|import\s*\(\s*['"]https?:/.test(source),
          `Executable remote/eval code in ${file}`,
        );
        assert.ok(
          !source.includes('localhost:3000') && !source.includes('/@vite/client'),
          'No dev/HMR runtime',
        );
      }
    }
  }
}
await walk(output);
for (const required of [
  'background.js',
  'content-scripts/overlay.js',
  'content-scripts/controller.js',
  'content-scripts/arrival.js',
  'content-scripts/left-click.js',
  'options.html',
  'THIRD_PARTY_NOTICES.txt',
]) {
  assert.ok(
    sizes.some((entry) => entry.file === required),
    `Missing packaged path: ${required}`,
  );
}
for (const file of ['controller', 'arrival', 'left-click']) {
  const code = await readFile(path.join(output, `content-scripts/${file}.js`), 'utf8');
  assert.ok(
    !/WebGLRenderer|createShader|compileShader|InstancedBufferGeometry/.test(code),
    `${file} must not contain a renderer`,
  );
  assert.ok(
    Buffer.byteLength(code) < (file === 'controller' ? 180_000 : 20_000),
    `${file} entrypoint exceeded its lightweight budget`,
  );
}
console.log(
  JSON.stringify(
    {
      target,
      manifestAudit: 'passed',
      output,
      files: sizes,
      totalBytes: sizes.reduce((sum, entry) => sum + entry.bytes, 0),
    },
    null,
    2,
  ),
);
