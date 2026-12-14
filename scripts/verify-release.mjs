import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { releaseInfo, directoryEntries } from './lib/release.mjs';
import { createZip, readZipEntries } from './lib/zip.mjs';
import { phaseArtifacts } from './evidence.mjs';

const { version, archive, directory, manifest } = await releaseInfo('chrome');
const actual = await readFile(archive),
  files = await directoryEntries(directory);
assert.ok(actual.equals(createZip(files)), 'Release ZIP is stale or not deterministic');
const zipSha256 = createHash('sha256').update(actual).digest('hex');
const reproduced = JSON.parse(await readFile(`${phaseArtifacts}/reproducible-build.json`, 'utf8'));
assert.equal(reproduced.zipSha256, zipSha256, 'Release ZIP does not match the clean frozen build');

const edgeInfo = await releaseInfo('edge');
assert.equal(edgeInfo.version, version, 'Edge build version differs from Chrome build');
const edgeActual = await readFile(edgeInfo.archive),
  edgeFiles = await directoryEntries(edgeInfo.directory);
assert.ok(
  edgeActual.equals(createZip(edgeFiles)),
  'Edge release ZIP is stale or not deterministic',
);
const edgeZipSha256 = createHash('sha256').update(edgeActual).digest('hex');
assert.equal(
  reproduced.edgeZipSha256,
  edgeZipSha256,
  'Edge release ZIP does not match the clean frozen build',
);

const packagedPolicy = readZipEntries(actual).get('privacy.html');
const edgePackagedPolicy = readZipEntries(edgeActual).get('privacy.html');
assert.ok(packagedPolicy && edgePackagedPolicy);
assert.ok(
  packagedPolicy.equals(await readFile('site/privacy.html')) &&
    edgePackagedPolicy.equals(await readFile('site/privacy.html')),
  'Hosted and bundled policies differ',
);
const policySha = createHash('sha256')
  .update(await readFile('docs/PRIVACY_POLICY.md'))
  .digest('hex');
assert.ok(
  packagedPolicy.toString('utf8').includes(`content="${policySha}"`),
  'Policy copy is stale',
);
assert.ok(readZipEntries(actual).has('LICENSE.txt'));
assert.ok(readZipEntries(edgeActual).has('LICENSE.txt'));
const mediaRoot = `assets/release/${version}`;
const media = JSON.parse(await readFile(`${mediaRoot}/provenance.json`, 'utf8'));
assert.equal(media.files.filter((file) => /^0\d-/.test(file.name)).length, 5);
for (const file of media.files) {
  const bytes = await readFile(`${mediaRoot}/${file.name}`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
  if (/^0\d-/.test(file.name)) {
    assert.equal(file.width, 1280);
    assert.equal(file.height, 800);
  }
}
const native = JSON.parse(await readFile(`${phaseArtifacts}/native-browser-results.json`, 'utf8'));
assert.equal(native.stats.unexpected, 0, 'Native suite has failures');
assert.equal(native.stats.skipped, 0, 'Native suite has skipped checks');
assert.equal(native.stats.flaky, 0, 'Native suite has flaky outcomes');
assert.ok(native.stats.expected > 0);
const headless = JSON.parse(
  await readFile(`${phaseArtifacts}/headless-browser-results.json`, 'utf8'),
);
assert.equal(headless.stats.unexpected, 0);
const report = {
  version,
  archive,
  bytes: actual.length,
  zipSha256,
  edgeArchive: edgeInfo.archive,
  edgeBytes: edgeActual.length,
  edgeZipSha256,
  manifestVersion: manifest.version,
  localCandidateAudit: 'passed',
  reproducibleArchive: true,
  nativePassed: native.stats.expected,
  headlessPassed: headless.stats.expected,
  mediaFiles: media.files.length,
  publicReleaseApproved: false,
  pending: [
    'physical GPU/reference-display benchmarks and timing calibration',
    'manual retail Chrome & Microsoft Edge public-site smoke tests',
    'final name clearance and publisher/support identity',
    'public privacy URL hosting/verification',
    'beta distribution, voluntary feedback and owner sign-off',
    'Chrome Web Store & Microsoft Edge Add-ons submission/review',
  ],
};
await mkdir(phaseArtifacts, { recursive: true });
await writeFile(`${phaseArtifacts}/release-candidate.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
