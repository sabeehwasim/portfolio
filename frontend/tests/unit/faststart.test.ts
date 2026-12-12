// @vitest-environment node
import { describe, expect, it } from "vitest";
import { faststart } from "../../scripts/faststart.mjs";

function box(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + body.length, 0);
  header.write(type, 4, "latin1");
  return Buffer.concat([header, body]);
}

/** A chunk offset table: version and flags, the count, then each offset in 4 bytes (stco) or 8 (co64). */
function offsets(type: "stco" | "co64", values: number[]): Buffer {
  const width = type === "stco" ? 4 : 8;
  const body = Buffer.alloc(8 + values.length * width);
  body.writeUInt32BE(values.length, 4);
  values.forEach((value, index) => {
    if (width === 4) body.writeUInt32BE(value, 8 + index * 4);
    else body.writeBigUInt64BE(BigInt(value), 8 + index * 8);
  });
  return box(type, body);
}

/** A file as Windows' transcoder writes it: header, media data, then the index pointing into the media data. */
function indexLast(type: "stco" | "co64") {
  const ftyp = box("ftyp", Buffer.from("mp42\0\0\0\0isommp42", "latin1"));
  const chunks = [Buffer.from("first chunk"), Buffer.from("second chunk")];
  const mdat = box("mdat", ...chunks);
  const first = ftyp.length + 8;
  const table = offsets(type, [first, first + chunks[0].length]);
  const moov = box("moov", box("mvhd", Buffer.alloc(12)), box("trak", box("mdia", box("minf", box("stbl", table)))));
  return { file: Buffer.concat([ftyp, mdat, moov]), chunks, moov };
}

function readOffsets(file: Buffer, type: "stco" | "co64"): number[] {
  const at = file.indexOf(type, 0, "latin1");
  const count = file.readUInt32BE(at + 8);
  return Array.from({ length: count }, (_, index) =>
    type === "stco" ? file.readUInt32BE(at + 12 + index * 4) : Number(file.readBigUInt64BE(at + 12 + index * 8)),
  );
}

function topLevel(file: Buffer): string[] {
  const types: string[] = [];
  for (let at = 0; at < file.length; at += file.readUInt32BE(at)) types.push(file.toString("latin1", at + 4, at + 8));
  return types;
}

describe("moving an MP4's index to the front", () => {
  it.each(["stco", "co64"] as const)("puts the index before the media data and moves its %s offsets with it", (type) => {
    const { file, chunks, moov } = indexLast(type);

    const fast = faststart(file);

    expect(topLevel(fast)).toEqual(["ftyp", "moov", "mdat"]);
    expect(fast.length).toBe(file.length);
    const [first, second] = readOffsets(fast, type);
    expect(readOffsets(fast, type)).toEqual(readOffsets(file, type).map((offset) => offset + moov.length));
    expect(fast.subarray(first, first + chunks[0].length).toString()).toBe("first chunk");
    expect(fast.subarray(second, second + chunks[1].length).toString()).toBe("second chunk");
  });

  it("leaves a file whose index is already first as it is", () => {
    const fast = faststart(indexLast("stco").file);
    expect(faststart(fast).equals(fast)).toBe(true);
  });

  it("refuses a file that isn't an MP4", () => {
    expect(() => faststart(Buffer.from("not a video at all"))).toThrow("isn't an MP4");
  });
});
