import { crc32 } from "node:zlib";

/**
 * Reads a zip of stored (uncompressed) files, for tests: walks the central directory, checks each local header, the
 * method and the CRC-32 (with Node's own, not the extension's), and throws on any mismatch.
 */
export function readZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("no end of central directory record");
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  let at = view.getUint32(end + 16, true);
  if (at + directorySize !== end) throw new Error("the central directory doesn't end where the end record starts");

  const files = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error(`entry ${i}: bad central header`);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    if (view.getUint32(at + 24, true) !== size) throw new Error(`entry ${i}: compressed size differs`);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (method !== 0) throw new Error(`${name}: not stored`);

    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`${name}: bad local header`);
    const localNameLength = view.getUint16(local + 26, true);
    const localExtraLength = view.getUint16(local + 28, true);
    if (decoder.decode(bytes.subarray(local + 30, local + 30 + localNameLength)) !== name) {
      throw new Error(`${name}: local header names a different file`);
    }
    if (view.getUint32(local + 14, true) !== crc || view.getUint32(local + 18, true) !== size) {
      throw new Error(`${name}: local header disagrees with the central directory`);
    }
    const start = local + 30 + localNameLength + localExtraLength;
    const data = bytes.slice(start, start + size);
    if (crc32(data) !== crc) throw new Error(`${name}: CRC-32 mismatch`);
    files.set(name, data);
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}
