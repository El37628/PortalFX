import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const signature = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 };
function safeName(name) {
  assert.ok(
    name &&
      !name.includes('\\') &&
      !name.includes('\0') &&
      !name.startsWith('/') &&
      !/^[A-Za-z]:/.test(name),
    'Unsafe ZIP path',
  );
  assert.ok(!name.split('/').some((part) => part === '.' || part === '..'), 'Unsafe ZIP path');
}
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Small ZIP32 release archive: fixed dates/modes, sorted UTF-8 names, no filesystem metadata. */
export function createZip(entries) {
  assert.ok(entries.size > 0 && entries.size < 2048, 'Invalid ZIP entry count');
  const locals = [],
    central = [];
  let offset = 0;
  for (const [name, content] of [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    safeName(name);
    const filename = Buffer.from(name),
      compressed = deflateRawSync(content, { level: 9 });
    const crc = crc32(content),
      local = Buffer.alloc(30),
      header = Buffer.alloc(46);
    local.writeUInt32LE(signature.local, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(33, 12); // 1980-01-01, 00:00:00; independent of checkout mtime/timezone.
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(filename.length, 26);
    header.writeUInt32LE(signature.central, 0);
    header.writeUInt16LE(0x314, 4); // Unix ZIP 2.0.
    local.copy(header, 6, 4, 26);
    header.writeUInt16LE(filename.length, 28);
    header.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    locals.push(local, filename, compressed);
    central.push(header, filename);
    offset += local.length + filename.length + compressed.length;
  }
  const directory = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(signature.end, 0);
  end.writeUInt16LE(entries.size, 8);
  end.writeUInt16LE(entries.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** Bounded ZIP32 reader for candidate and preserved upgrade-fixture archives. */
export function readZipEntries(buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--)
    if (
      buffer.readUInt32LE(i) === signature.end &&
      i + 22 + buffer.readUInt16LE(i + 20) === buffer.length
    ) {
      end = i;
      break;
    }
  assert.ok(end >= 0, 'Invalid ZIP end record');
  assert.equal(buffer.readUInt16LE(end + 4), 0, 'Unsupported multi-disk ZIP');
  assert.equal(buffer.readUInt16LE(end + 6), 0, 'Unsupported multi-disk ZIP');
  const count = buffer.readUInt16LE(end + 10),
    directorySize = buffer.readUInt32LE(end + 12);
  let offset = buffer.readUInt32LE(end + 16),
    bytes = 0;
  const directoryStart = offset,
    entries = new Map();
  assert.ok(count > 0 && count < 2048 && offset + directorySize === end, 'Invalid ZIP directory');
  for (let i = 0; i < count; i++) {
    assert.ok(offset + 46 <= end, 'Truncated ZIP directory');
    assert.equal(buffer.readUInt32LE(offset), signature.central, 'Invalid ZIP directory');
    const flags = buffer.readUInt16LE(offset + 8),
      method = buffer.readUInt16LE(offset + 10);
    assert.equal(flags & 1, 0, 'Encrypted ZIP unsupported');
    const crc = buffer.readUInt32LE(offset + 16),
      compressed = buffer.readUInt32LE(offset + 20),
      size = buffer.readUInt32LE(offset + 24);
    const nameSize = buffer.readUInt16LE(offset + 28),
      extra = buffer.readUInt16LE(offset + 30),
      comment = buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42),
      next = offset + 46 + nameSize + extra + comment;
    assert.ok(next <= end && local + 30 <= directoryStart, 'Truncated ZIP entry');
    const name = buffer.subarray(offset + 46, offset + 46 + nameSize).toString('utf8');
    safeName(name);
    assert.ok(!entries.has(name), 'Duplicate ZIP entry');
    offset = next;
    if (name.endsWith('/')) continue;
    bytes += size;
    assert.ok(
      size <= 32 * 1024 * 1024 && bytes <= 64 * 1024 * 1024,
      'ZIP exceeds release extraction limit',
    );
    assert.equal(buffer.readUInt32LE(local), signature.local, 'Invalid ZIP local entry');
    const localNameSize = buffer.readUInt16LE(local + 26),
      localExtra = buffer.readUInt16LE(local + 28);
    assert.equal(
      buffer.subarray(local + 30, local + 30 + localNameSize).toString('utf8'),
      name,
      'ZIP path mismatch',
    );
    const start = local + 30 + localNameSize + localExtra;
    assert.ok(start + compressed <= directoryStart, 'Truncated ZIP data');
    const raw = buffer.subarray(start, start + compressed);
    assert.ok(method === 0 || method === 8, 'Unsupported ZIP compression');
    const content =
      method === 8 ? inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }) : raw;
    assert.equal(content.length, size, 'ZIP size mismatch');
    assert.equal(crc32(content), crc, 'ZIP CRC mismatch');
    entries.set(name, content);
  }
  assert.equal(offset, directoryStart + directorySize, 'ZIP directory size mismatch');
  return entries;
}
