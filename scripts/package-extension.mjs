import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { createZip } from './lib/zip.mjs';
import { directoryEntries, parseReleaseTarget, releaseInfo } from './lib/release.mjs';

const target = parseReleaseTarget();
const { archive, directory, version } = await releaseInfo(target);
const zip = createZip(await directoryEntries(directory));
await writeFile(archive, zip);
const sha256 = createHash('sha256').update(zip).digest('hex');
await writeFile(`${archive}.sha256`, `${sha256}  ${archive.split('/').pop()}\n`);
console.log(JSON.stringify({ target, version, archive, bytes: zip.length, sha256 }, null, 2));
