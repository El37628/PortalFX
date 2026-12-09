import type { Buffer } from 'node:buffer';
export function crc32(bytes: Uint8Array): number;
export function createZip(entries: Map<string, Buffer>): Buffer;
export function readZipEntries(buffer: Buffer): Map<string, Buffer>;
