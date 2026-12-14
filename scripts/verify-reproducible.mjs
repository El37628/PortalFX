import { phaseArtifacts } from './evidence.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createZip } from './lib/zip.mjs';
import { directoryEntries } from './lib/release.mjs';

const root = process.cwd();
const temporary = await mkdtemp(path.join(os.tmpdir(), 'portalfx-repro-'));
const ignored = new Set([
  'node_modules',
  '.git',
  '.wxt',
  '.output',
  'dist',
  'test-results',
  'playwright-report',
  'coverage',
]);
async function hashes(directory) {
  const result = {};
  async function walk(current) {
    for (const entry of (await readdir(current, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name, 'en'),
    )) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(file);
      else
        result[path.relative(directory, file)] = createHash('sha256')
          .update(await readFile(file))
          .digest('hex');
    }
  }
  await walk(directory);
  return result;
}
function run(args) {
  const result = spawnSync('pnpm', args, { cwd: temporary, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Fresh checkout command failed: pnpm ${args.join(' ')}`);
}
try {
  await cp(root, temporary, {
    recursive: true,
    filter: (file) =>
      !path
        .relative(root, file)
        .split(path.sep)
        .some((component) => ignored.has(component) || component.startsWith('.env')),
  });
  run(['install', '--frozen-lockfile', '--offline']);
  run(['typecheck']);
  run(['build']);
  run(['build:edge']);
  const output = {};
  let zipSha256;
  let edgeZipSha256;
  for (const directory of [
    'apps/extension/.output/chrome-mv3',
    'apps/extension/.output/edge-mv3',
    'apps/playground/dist',
  ]) {
    const original = await hashes(path.join(root, directory));
    const fresh = await hashes(path.join(temporary, directory));
    assert.deepEqual(fresh, original, `${directory} differs in a clean install/build`);
    output[directory] = original;
    if (directory.endsWith('chrome-mv3') || directory.endsWith('edge-mv3')) {
      const originalZip = createZip(await directoryEntries(path.join(root, directory)));
      const freshZip = createZip(await directoryEntries(path.join(temporary, directory)));
      assert.ok(originalZip.equals(freshZip), 'Release ZIP differs after a clean frozen build');
      const digest = createHash('sha256').update(originalZip).digest('hex');
      if (directory.endsWith('chrome-mv3')) zipSha256 = digest;
      else edgeZipSha256 = digest;
    }
  }
  await mkdir(phaseArtifacts, { recursive: true });
  await writeFile(
    `${phaseArtifacts}/reproducible-build.json`,
    JSON.stringify(
      {
        node: process.version,
        frozenOfflineInstall: true,
        zipSha256,
        edgeZipSha256,
        outputs: output,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'Fresh offline frozen install, strict types and all Chrome/Edge/Playground production builds passed; all output SHA-256 hashes match.',
  );
} finally {
  await rm(temporary, { recursive: true, force: true });
}
