// @ts-check
// A small zip writer. Files are stored as they are, not compressed, which is all an .xlsx file needs.
"use strict";

(() => {
  // CRC-32 as zip files use it, worked out a byte at a time from a table.
  const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });

  /**
   * @param {Uint8Array} bytes
   * @returns {number}
   */
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  // Every file is dated 12 December 2026 at midnight, so the same table always gives the same bytes.
  const DOS_TIME = 0;
  const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 12;
  const VERSION = 20; // zip 2.0
  const UTF8_NAMES = 0x0800;

  /**
   * A zip holding the entries, in the order given.
   * @param {ZipEntry[]} entries
   * @returns {Uint8Array<ArrayBuffer>}
   */
  function zipStored(entries) {
    const encoder = new TextEncoder();
    const files = entries.map(({ name, data }) => ({ name: encoder.encode(name), data, crc: crc32(data) }));
    const localSize = files.reduce((sum, file) => sum + 30 + file.name.length + file.data.length, 0);
    const directorySize = files.reduce((sum, file) => sum + 46 + file.name.length, 0);
    const out = new Uint8Array(localSize + directorySize + 22);
    const view = new DataView(out.buffer);

    /** The fields a local header and its central directory entry share, from "version needed" to the name length. */
    const shared = (/** @type {number} */ at, /** @type {typeof files[number]} */ file) => {
      view.setUint16(at, VERSION, true);
      view.setUint16(at + 2, UTF8_NAMES, true);
      view.setUint16(at + 4, 0, true); // stored
      view.setUint16(at + 6, DOS_TIME, true);
      view.setUint16(at + 8, DOS_DATE, true);
      view.setUint32(at + 10, file.crc, true);
      view.setUint32(at + 14, file.data.length, true);
      view.setUint32(at + 18, file.data.length, true);
      view.setUint16(at + 22, file.name.length, true);
    };

    let at = 0;
    /** @type {number[]} */
    const offsets = [];
    for (const file of files) {
      offsets.push(at);
      view.setUint32(at, 0x04034b50, true);
      shared(at + 4, file);
      out.set(file.name, at + 30);
      out.set(file.data, at + 30 + file.name.length);
      at += 30 + file.name.length + file.data.length;
    }

    const directoryStart = at;
    files.forEach((file, i) => {
      view.setUint32(at, 0x02014b50, true);
      view.setUint16(at + 4, VERSION, true); // made by
      shared(at + 6, file);
      view.setUint32(at + 42, offsets[i], true);
      out.set(file.name, at + 46);
      at += 46 + file.name.length;
    });

    view.setUint32(at, 0x06054b50, true);
    view.setUint16(at + 8, files.length, true);
    view.setUint16(at + 10, files.length, true);
    view.setUint32(at + 12, at - directoryStart, true);
    view.setUint32(at + 16, directoryStart, true);
    return out;
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.zip ??= { crc32, zipStored };
})();
