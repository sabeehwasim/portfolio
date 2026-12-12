// Moves an MP4's index (its moov box) in front of the media data, so a browser can start playing before the whole
// file has arrived. Windows' transcoder writes the index last. The index's chunk offsets (stco and co64 boxes)
// point into the media data, which moves down by the index's size, so each offset grows by that much.

/** Boxes that hold other boxes on the way down to the chunk offsets. */
const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl"]);

/**
 * The boxes from `start` to `end`: where each starts, its whole size and its header's size.
 * @param {Buffer} file
 * @param {number} start
 * @param {number} end
 * @returns {{ type: string, start: number, size: number, header: number }[]}
 */
function boxes(file, start, end) {
  const found = [];
  for (let at = start; at + 8 <= end; ) {
    let size = file.readUInt32BE(at);
    let header = 8;
    if (size === 1) {
      size = Number(file.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) throw new Error("This file isn't an MP4: a box runs past its end.");
    found.push({ type: file.toString("latin1", at + 4, at + 8), start: at, size, header });
    at += size;
  }
  return found;
}

/**
 * Adds `shift` to every chunk offset under the boxes from `start` to `end`, in place.
 * @param {Buffer} index
 * @param {number} start
 * @param {number} end
 * @param {number} shift
 */
function shiftOffsets(index, start, end, shift) {
  for (const box of boxes(index, start, end)) {
    const body = box.start + box.header;
    if (CONTAINERS.has(box.type)) {
      shiftOffsets(index, body, box.start + box.size, shift);
    } else if (box.type === "stco" || box.type === "co64") {
      const count = index.readUInt32BE(body + 4);
      for (let entry = 0; entry < count; entry += 1) {
        if (box.type === "stco") {
          const at = body + 8 + entry * 4;
          const moved = index.readUInt32BE(at) + shift;
          if (moved > 0xffff_ffff) throw new Error("The file is too large to move its index this way.");
          index.writeUInt32BE(moved, at);
        } else {
          const at = body + 8 + entry * 8;
          index.writeBigUInt64BE(index.readBigUInt64BE(at) + BigInt(shift), at);
        }
      }
    }
  }
}

/**
 * The same MP4 with its index first. A file whose index already comes first is returned as it is.
 * @param {Buffer} file
 * @returns {Buffer}
 */
export function faststart(file) {
  const top = boxes(file, 0, file.length);
  const moov = top.find((box) => box.type === "moov");
  const mdat = top.find((box) => box.type === "mdat");
  if (top[0]?.type !== "ftyp" || !moov || !mdat) throw new Error("This file isn't an MP4 with an index and media data.");
  if (moov.start < mdat.start) return file;

  const index = Buffer.from(file.subarray(moov.start, moov.start + moov.size));
  shiftOffsets(index, moov.header, moov.size, moov.size);
  /** @param {{ start: number, size: number }} box */
  const bytes = (box) => file.subarray(box.start, box.start + box.size);
  const before = top.filter((box) => box.start < mdat.start);
  const after = top.filter((box) => box.start >= mdat.start && box !== moov);
  return Buffer.concat([...before.map(bytes), index, ...after.map(bytes)]);
}
