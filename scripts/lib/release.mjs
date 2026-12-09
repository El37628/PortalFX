import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export const extensionDirectory = path.resolve('apps/extension/.output/chrome-mv3');
export async function releaseInfo() {
  const manifest = JSON.parse(
    await readFile(path.join(extensionDirectory, 'manifest.json'), 'utf8'),
  );
  const version = manifest.version_name ?? manifest.version;
  if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version))
    throw new Error('Unexpected release version');
  return {
    manifest,
    version,
    archive: path.resolve(`apps/extension/.output/portalfx-${version}-chrome.zip`),
  };
}
export async function directoryEntries(directory) {
  const files = new Map();
  async function visit(folder) {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      const filename = path.join(folder, item.name);
      if (item.isDirectory()) await visit(filename);
      else if (item.isFile())
        files.set(
          path.relative(directory, filename).split(path.sep).join('/'),
          await readFile(filename),
        );
      else throw new Error('Release output must not contain symlinks');
    }
  }
  await visit(directory);
  return files;
}
