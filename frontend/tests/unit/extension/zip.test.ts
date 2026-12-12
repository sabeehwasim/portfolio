import { afterAll, describe, expect, it } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";
import { readZip } from "./zip-reader";

const { zip } = loadPageScripts("zip");
afterAll(() => resetPageScripts());

const encode = (text: string) => new TextEncoder().encode(text);

const entries = [
  { name: "[Content_Types].xml", data: encode("<Types/>") },
  { name: "xl/worksheets/sheet1.xml", data: encode("<worksheet>Prix d'été</worksheet>") },
  { name: "prix-é.xml", data: Uint8Array.from({ length: 300 }, (_, i) => (i * 7) % 256) },
  { name: "empty.txt", data: new Uint8Array() },
];

describe("zip", () => {
  it("crc32 matches known values", () => {
    expect(zip.crc32(new Uint8Array())).toBe(0);
    expect(zip.crc32(encode("123456789"))).toBe(0xcbf43926);
  });

  it("a stored zip reads back with every name, byte and CRC", () => {
    const files = readZip(zip.zipStored(entries));
    expect([...files.keys()]).toEqual(entries.map((entry) => entry.name));
    // Compared as plain arrays: in jsdom, TextEncoder's arrays come from another realm than the global Uint8Array.
    for (const entry of entries) expect([...files.get(entry.name)!]).toEqual([...entry.data]);
  });

  it("is the same bytes every time", () => {
    const first = zip.zipStored(entries);
    expect(zip.zipStored(entries)).toEqual(first);
    const view = new DataView(first.buffer, first.byteOffset, first.byteLength);
    expect(view.getUint16(10, true)).toBe(0); // time: midnight
    expect(view.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (12 << 5) | 12); // date: 12 December 2026
    expect(view.getUint16(6, true) & 0x0800).toBe(0x0800); // names are UTF-8
  });
});
