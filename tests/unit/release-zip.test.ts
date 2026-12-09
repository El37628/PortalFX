import { describe, expect, it } from 'vitest';
import { createZip, readZipEntries, crc32 } from '../../scripts/lib/zip.mjs';

describe('deterministic release archive', () => {
  const files = new Map([
    ['manifest.json', Buffer.from('{"manifest_version":3}')],
    ['icons/empty.txt', Buffer.alloc(0)],
  ]);
  it('round-trips binary files and empty entries, independent of entry insertion order', () => {
    const bytes = createZip(files);
    expect(bytes).toEqual(createZip(new Map([...files].reverse())));
    expect(readZipEntries(bytes)).toEqual(files);
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });
  it('rejects traversal, absolute paths, corrupted payloads and truncated directories', () => {
    for (const name of ['../escape', '/absolute', 'C:/escape', 'icons/../escape', 'a\\b'])
      expect(() => createZip(new Map([[name, Buffer.from('x')]]))).toThrow('Unsafe ZIP path');
    const bytes = createZip(files);
    expect(() => readZipEntries(bytes.subarray(0, bytes.length - 1))).toThrow();
    // Corrupt the central CRC, leaving deflate valid: integrity must still fail.
    const corrupt = Buffer.from(bytes);
    const central = corrupt.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    corrupt.writeUInt32LE((corrupt.readUInt32LE(central + 16) ^ 0xffffffff) >>> 0, central + 16);
    expect(() => readZipEntries(corrupt)).toThrow('ZIP CRC mismatch');
  });
});
