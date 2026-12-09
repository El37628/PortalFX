import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { createZip } from './lib/zip.mjs';
import { directoryEntries, extensionDirectory, releaseInfo } from './lib/release.mjs';

const { archive, version } = await releaseInfo();
const zip = createZip(await directoryEntries(extensionDirectory));
await writeFile(archive, zip);
const sha256 = createHash('sha256').update(zip).digest('hex');
await writeFile(`${archive}.sha256`, `${sha256}  ${archive.split('/').pop()}\n`);
console.log(JSON.stringify({ version, archive, bytes: zip.length, sha256 }, null, 2));
