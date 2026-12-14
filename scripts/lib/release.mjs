import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const RELEASE_TARGETS = new Set(['chrome', 'edge']);

export function parseReleaseTarget(argv = process.argv.slice(2)) {
  const flag = argv.find((arg) => arg.startsWith('--target='));
  const raw = (flag ? flag.slice('--target='.length) : process.env.PORTALFX_TARGET) ?? 'chrome';
  if (!RELEASE_TARGETS.has(raw)) {
    throw new Error(`Unsupported release target "${raw}". Expected chrome or edge.`);
  }
  return raw;
}

export function targetExtensionDirectory(target = 'chrome') {
  if (!RELEASE_TARGETS.has(target)) {
    throw new Error(`Unsupported release target "${target}". Expected chrome or edge.`);
  }
  return path.resolve(`apps/extension/.output/${target}-mv3`);
}

export const extensionDirectory = targetExtensionDirectory('chrome');

export async function releaseInfo(target = 'chrome') {
  const directory = targetExtensionDirectory(target);
  const manifest = JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8'));
  const version = manifest.version_name ?? manifest.version;
  if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version))
    throw new Error('Unexpected release version');
  return {
    target,
    directory,
    manifest,
    version,
    archive: path.resolve(`apps/extension/.output/portalfx-${version}-${target}.zip`),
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
