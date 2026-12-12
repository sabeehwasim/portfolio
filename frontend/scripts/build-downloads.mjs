// Makes the zips the site offers for download from the folders they come from, and lib/download-sizes.json, the
// sizes their links give: `npm run downloads`. Unit tests check that each committed zip is exactly its folder zipped
// and that the sizes are theirs, so a zip or a size left out of date fails the tests.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";

/** The frontend folder. The paths in DOWNLOADS are relative to it. */
const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Each download: the folder it's made from, the path its files get inside the zip, the zip under `public/`, and the
 * files left out, as paths inside the folder.
 * @type {{ folder: string; prefix: string; file: string; exclude: string[] }[]}
 */
export const DOWNLOADS = [
  // The extension's files sit at the top of the zip. Unzipping it on Windows or macOS then makes one table-export
  // folder with the manifest straight inside, which is the folder Chrome's Load unpacked wants.
  {
    folder: "../extensions/chrome",
    prefix: "",
    file: "public/downloads/table-export.zip",
    exclude: ["tsconfig.json", "globals.d.ts"],
  },
  // The plugin's files sit in a sw-opening-hours folder, the way WordPress's Upload Plugin wants a plugin zip: it
  // unzips the folder into wp-content/plugins. Its tests live beside the folder, so they stay out.
  {
    folder: "../wordpress/sw-opening-hours",
    prefix: "sw-opening-hours/",
    file: "public/downloads/sw-opening-hours.zip",
    exclude: [],
  },
];

/** Files whose line endings become LF, whatever the checkout gave them, so every machine makes the same zip. */
const TEXT = new Set([".js", ".json", ".md", ".php", ".txt", ".css", ".svg", ".html"]);
/** 2026-12-12 00:00 as an MS-DOS date and time: every entry gets it, so the same files make the same bytes. */
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 12;
const DOS_TIME = 0;
/** General-purpose flag 11: the names are UTF-8. */
const UTF8_NAMES = 0x0800;

/**
 * The folder's files as paths inside it, with forward slashes, in code-unit order. Hidden files, such as a .DS_Store
 * a Mac leaves behind, are skipped.
 * @param {string} root
 * @param {string} [dir]
 * @returns {string[]}
 */
function filesIn(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .flatMap((entry) => {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) return filesIn(root, path);
      return entry.isFile() ? [path] : [];
    })
    .sort();
}

/**
 * A file's bytes for the zip: a text file with each CRLF made LF, anything else as it is.
 * @param {string} path
 * @returns {Buffer}
 */
function contents(path) {
  const bytes = readFileSync(path);
  if (!TEXT.has(extname(path).toLowerCase())) return bytes;
  const out = Buffer.alloc(bytes.length);
  let length = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) continue;
    out[length++] = bytes[i];
  }
  return out.subarray(0, length);
}

/**
 * The fields a local header and a central directory entry share, from "version needed" to the extra field's length.
 * @param {number} crc
 * @param {number} size
 * @param {number} nameLength
 */
function shared(crc, size, nameLength) {
  const fields = Buffer.alloc(26);
  fields.writeUInt16LE(20, 0); // version needed to extract: 2.0
  fields.writeUInt16LE(UTF8_NAMES, 2);
  fields.writeUInt16LE(0, 4); // stored, not compressed
  fields.writeUInt16LE(DOS_TIME, 6);
  fields.writeUInt16LE(DOS_DATE, 8);
  fields.writeUInt32LE(crc, 10);
  fields.writeUInt32LE(size, 14); // compressed size
  fields.writeUInt32LE(size, 18); // uncompressed size
  fields.writeUInt16LE(nameLength, 22);
  fields.writeUInt16LE(0, 24); // no extra field
  return fields;
}

/**
 * The folder as a zip of stored files, each named `prefix` + its path inside the folder, leaving out `exclude`.
 * The same files always make the same bytes.
 * @param {string} folder relative to the frontend folder, or absolute
 * @param {string} prefix such as "sw-opening-hours/", or "" for none
 * @param {string[]} exclude paths inside the folder
 * @returns {Buffer}
 */
export function zipFolder(folder, prefix, exclude) {
  const root = resolve(FRONTEND, folder);
  const skip = new Set(exclude);
  /** @type {Buffer[]} */
  const entries = [];
  /** @type {Buffer[]} */
  const directory = [];
  let offset = 0;
  let count = 0;

  for (const path of filesIn(root).filter((file) => !skip.has(file))) {
    const name = Buffer.from(prefix + path, "utf8");
    const data = contents(join(root, path));
    const fields = shared(crc32(data), data.length, name.length);

    const local = Buffer.alloc(4);
    local.writeUInt32LE(0x04034b50, 0);
    entries.push(local, fields, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // made by: MS-DOS, zip 2.0
    fields.copy(central, 6);
    // The comment's length, disk number and attributes stay zero.
    central.writeUInt32LE(offset, 42);
    directory.push(central, name);

    offset += 4 + fields.length + name.length + data.length;
    count++;
  }

  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8); // entries on this disk
  end.writeUInt16LE(count, 10); // entries in all
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...entries, directoryBytes, end]);
}

/** Where the sizes go: the site reads them from here, so a page rendered on request needn't find public/. */
const SIZES = "lib/download-sizes.json";

if (import.meta.main) {
  /** @type {Record<string, number>} each zip's bytes, by the path its link gives */
  const sizes = {};
  for (const { folder, prefix, file, exclude } of DOWNLOADS) {
    const zip = zipFolder(folder, prefix, exclude);
    const path = join(FRONTEND, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, zip);
    sizes[file.replace(/^public/, "")] = zip.length;
    console.log(`${file}: ${zip.length} bytes`);
  }
  writeFileSync(join(FRONTEND, SIZES), `${JSON.stringify(sizes, null, 2)}\n`);
  console.log(`${SIZES}: written`);
}
