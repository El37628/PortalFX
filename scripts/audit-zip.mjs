import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
import { readZipEntries } from './lib/zip.mjs';
import { releaseInfo, directoryEntries, parseReleaseTarget } from './lib/release.mjs';
import { phaseArtifacts } from './evidence.mjs';

const target = parseReleaseTarget();
const { archive: zipPath, directory, version } = await releaseInfo(target);
const zipBuffer = await readFile(zipPath);
const entries = readZipEntries(zipBuffer);

// 1. Validate manifest directly inside the ZIP archive
assert.ok(entries.has('manifest.json'), 'ZIP missing manifest.json');
const manifest = JSON.parse(entries.get('manifest.json').toString('utf8'));
assert.equal(manifest.manifest_version, 3);
assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
assert.ok(!manifest.host_permissions?.length, 'ZIP manifest has forbidden host_permissions');
assert.ok(!manifest.content_scripts?.length, 'ZIP manifest has static content_scripts');
assert.ok(!manifest.web_accessible_resources?.length, 'ZIP manifest has web_accessible_resources');
assert.equal(manifest.incognito, 'not_allowed');
assert.equal(
  manifest.content_security_policy?.extension_pages,
  "script-src 'self'; object-src 'self';",
);
assert.ok(!manifest.externally_connectable, 'ZIP manifest must not expose externally_connectable');

// 2. Verify required notices and zero disallowed assets inside the ZIP
assert.ok(entries.has('THIRD_PARTY_NOTICES.txt'), 'ZIP missing THIRD_PARTY_NOTICES.txt');
const expectedNotices = await readFile('apps/extension/public/THIRD_PARTY_NOTICES.txt');
assert.equal(
  Buffer.compare(entries.get('THIRD_PARTY_NOTICES.txt'), expectedNotices),
  0,
  'ZIP THIRD_PARTY_NOTICES.txt differs from generated notice file',
);

const chunksSummary = {};
for (const [name, data] of entries) {
  assert.ok(!name.endsWith('.map'), `Source map leaked into ZIP: ${name}`);
  assert.ok(!name.includes('..') && !path.isAbsolute(name), `Unsafe ZIP path: ${name}`);
  chunksSummary[name] = data.length;
  if (name.endsWith('.js') || name.endsWith('.html') || name.endsWith('.css')) {
    const text = data.toString('utf8');
    assert.ok(
      !/\beval\s*\(|new\s+Function\s*\(|import\s*\(\s*['"]https?:/.test(text),
      `Dynamic/remote execution in ZIP file ${name}`,
    );
    assert.ok(
      !/https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.|unpkg\.com|cdn\.jsdelivr\.net)/i.test(
        text,
      ),
      `External CDN asset reference in ZIP file ${name}`,
    );
    assert.ok(
      !text.includes('localhost:3000') && !text.includes('/@vite/client'),
      `Dev/HMR code in ZIP file ${name}`,
    );
  }
}

const popupEntry = [...entries.keys()].find((k) => /^chunks\/popup-.*\.js$/.test(k));
const optionsEntry = [...entries.keys()].find((k) => /^chunks\/options-.*\.js$/.test(k));
assert.ok(popupEntry, 'Missing popup chunk in ZIP');
assert.ok(optionsEntry, 'Missing options Studio chunk in ZIP');
assert.ok(
  entries.get(popupEntry).length < 15_000,
  `Popup chunk too large: ${entries.get(popupEntry).length}`,
);
assert.ok(
  entries.get(optionsEntry).length < 100_000,
  `Options Studio shell chunk too large: ${entries.get(optionsEntry).length}`,
);
for (const lightweight of [
  popupEntry,
  'content-scripts/arrival.js',
  'content-scripts/left-click.js',
  'content-scripts/controller.js',
]) {
  const code = entries.get(lightweight).toString('utf8');
  assert.ok(
    !/WebGLRenderer|InstancedBufferGeometry/.test(code),
    `${lightweight} in ZIP contains renderer code`,
  );
}

// Compare the actual archive to this build, rather than auditing a stale ZIP.
const built = await directoryEntries(directory);
assert.deepEqual(
  [...entries.keys()].sort(),
  [...built.keys()].sort(),
  'ZIP differs from built files',
);
for (const [name, data] of built)
  assert.ok(data.equals(entries.get(name)), `ZIP differs from build: ${name}`);
assert.ok(
  entries.get('LICENSE.txt')?.equals(await readFile('LICENSE')),
  'Project MIT license missing or stale',
);
for (const size of [16, 32, 48, 128]) {
  const name = `icons/${size}.png`;
  assert.equal(manifest.icons?.[size], name, 'Missing manifest icon');
  assert.ok(entries.has(name), `Missing packaged ${size}px icon`);
  const png = PNG.sync.read(entries.get(name));
  assert.equal(png.width, size);
  assert.equal(png.height, size);
}

// 3. Audit production dependency licenses (no restrictive copyleft/unrecognized runtime deps)
const ALLOWED_LICENSES = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
]);
const licenseInventory = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], { encoding: 'utf8' }),
);
const checkedLicenses = [];
for (const entriesList of Object.values(licenseInventory)) {
  for (const pkg of entriesList) {
    if (pkg.name.startsWith('@portalfx/')) continue;
    assert.ok(
      ALLOWED_LICENSES.has(pkg.license),
      `Unapproved production license ${pkg.license} on ${pkg.name}`,
    );
    checkedLicenses.push({
      name: pkg.name,
      version: pkg.versions.join(', '),
      license: pkg.license,
    });
  }
}
const attributionDoc = await readFile('assets/ATTRIBUTION.md', 'utf8');
assert.ok(
  attributionDoc.includes('No downloaded artwork'),
  'Asset provenance confirmation missing',
);

const report = {
  target,
  zipAudit: 'passed',
  archive: path.relative('.', zipPath),
  zipBytes: zipBuffer.length,
  entryCount: entries.size,
  entries: chunksSummary,
  productionDependencies: checkedLicenses.length,
  version,
  sha256: createHash('sha256').update(zipBuffer).digest('hex'),
  exactBuiltOutput: true,
};
await mkdir(phaseArtifacts, { recursive: true });
const auditFilename = target === 'chrome' ? 'zip-audit.json' : `zip-audit-${target}.json`;
await writeFile(`${phaseArtifacts}/${auditFilename}`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
