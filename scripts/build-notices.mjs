import { execFileSync } from 'node:child_process';
import { readFile, readdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

const inventory = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], { encoding: 'utf8' }),
);
const packages = Object.values(inventory)
  .flat()
  .filter((entry) => !entry.name.startsWith('@portalfx/'))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));
const sections = [
  await readFile('assets/notices/runtime-base.txt', 'utf8'),
  '\nAdditional installed production dependency licenses\n',
];
for (const entry of packages) {
  const directory = entry.paths[0];
  const license = (await readdir(directory))
    .sort()
    .find((name) => /^(?:licen[cs]e|copying)(?:\.(?:md|txt))?$/i.test(name));
  if (!license) throw new Error(`Missing license text for ${entry.name}`);
  sections.push(
    `\n--- ${entry.name}@${entry.versions.join(', ')} ---\n\n${await readFile(path.join(directory, license), 'utf8')}`,
  );
}
await writeFile('apps/extension/public/THIRD_PARTY_NOTICES.txt', sections.join('\n'));
await copyFile('LICENSE', 'apps/extension/public/LICENSE.txt');
await import('./build-release-docs.mjs');
console.log(
  `Bundled license notices prepared for ${packages.length} production dependencies and WXT runtime helpers.`,
);
