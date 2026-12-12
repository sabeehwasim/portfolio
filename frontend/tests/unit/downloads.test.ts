// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadSize } from "@/lib/downloads";
import SIZES from "@/lib/download-sizes.json";
import { DOWNLOADS, zipFolder } from "@/scripts/build-downloads.mjs";
import { readZip } from "./extension/zip-reader";

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), "../..");
const EXTENSION = join(FRONTEND, "../extensions/chrome");
const PLUGIN = join(FRONTEND, "../wordpress/sw-opening-hours");
const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

describe("the site's downloads", () => {
  it("each committed download is exactly its folder, zipped", () => {
    expect(DOWNLOADS.length).toBeGreaterThan(0);
    for (const { folder, prefix, file, exclude } of DOWNLOADS) {
      const committed = readFileSync(join(FRONTEND, file));
      expect(zipFolder(folder, prefix, exclude).equals(committed), `${file} is out of date: run npm run downloads`).toBe(
        true,
      );
    }
  });

  it("the sizes the pages give are the committed zips' sizes", () => {
    const sizes: Record<string, number> = SIZES;
    expect(Object.keys(sizes).sort()).toEqual(DOWNLOADS.map(({ file }) => file.replace(/^public/, "")).sort());
    for (const { file } of DOWNLOADS) {
      expect(sizes[file.replace(/^public/, "")], `${file}'s size is out of date: run npm run downloads`).toBe(
        statSync(join(FRONTEND, file)).size,
      );
    }
  });

  it("downloadSize doesn't read public/, so a page rendered on request, away from the files, has it too", () => {
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(tmpdir());
    try {
      const bytes = statSync(join(FRONTEND, "public/downloads/table-export.zip")).size;
      expect(downloadSize("/downloads/table-export.zip")).toBe(`${Math.ceil(bytes / 1024)} KB`);
    } finally {
      cwd.mockRestore();
    }
  });

  it("the extension zip holds the extension's files and not its type-checking files", () => {
    const files = readZip(readFileSync(join(FRONTEND, "public/downloads/table-export.zip")));
    const names = [...files.keys()];
    // At the top of the zip: unzipping it on Windows or macOS makes one table-export folder with the manifest
    // straight inside, the folder Chrome's Load unpacked wants.
    expect(names).toEqual(expect.arrayContaining(["manifest.json", "background.js", "page/read.js", "icons/icon-128.png"]));
    expect(names).not.toContain("tsconfig.json");
    expect(names).not.toContain("globals.d.ts");
    expect(text(files.get("manifest.json"))).toBe(readFileSync(join(EXTENSION, "manifest.json"), "utf8"));
    expect([...files.get("icons/icon-128.png")!]).toEqual([...readFileSync(join(EXTENSION, "icons/icon-128.png"))]);
  });

  it("the plugin zip holds the plugin folder", () => {
    const files = readZip(readFileSync(join(FRONTEND, "public/downloads/sw-opening-hours.zip")));
    const names = [...files.keys()];
    // WordPress's Upload Plugin unzips it into wp-content/plugins, so everything sits in the plugin's own folder.
    expect(names.filter((name) => !name.startsWith("sw-opening-hours/"))).toEqual([]);
    expect(names).toEqual(
      expect.arrayContaining([
        "sw-opening-hours/sw-opening-hours.php",
        "sw-opening-hours/includes/class-schedule.php",
        "sw-opening-hours/blocks/status/block.json",
        "sw-opening-hours/uninstall.php",
        "sw-opening-hours/readme.txt",
      ]),
    );
    // The tests live beside the plugin folder, not in it.
    expect(names.filter((name) => /test/i.test(name))).toEqual([]);
    expect(text(files.get("sw-opening-hours/sw-opening-hours.php"))).toBe(
      readFileSync(join(PLUGIN, "sw-opening-hours.php"), "utf8"),
    );
  });
});

describe("zipFolder", () => {
  let folder = "";
  afterEach(() => {
    if (folder) rmSync(folder, { recursive: true, force: true });
    folder = "";
  });

  function makeFolder(files: Record<string, string | Uint8Array>): string {
    folder = mkdtempSync(join(tmpdir(), "zip-folder-"));
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), contents);
    }
    return folder;
  }

  it("zips the files in path order under the prefix, leaving out the excluded ones and hidden files", () => {
    const root = makeFolder({
      "b.txt": "b",
      "a/z.js": "z",
      "a/b.json": "{}",
      "skip.d.ts": "x",
      ".DS_Store": "x",
    });
    const names = [...readZip(zipFolder(root, "kit/", ["skip.d.ts"])).keys()];
    expect(names).toEqual(["kit/a/b.json", "kit/a/z.js", "kit/b.txt"]);
  });

  it("makes text files' line endings LF and leaves other files byte for byte", () => {
    const binary = new Uint8Array([0x89, 0x0d, 0x0a, 0x1a, 0x0d]);
    const root = makeFolder({ "page.js": "one\r\ntwo\r\n", "notes.md": "a\r\nb", "icon.png": binary });
    const files = readZip(zipFolder(root, "", []));
    expect(text(files.get("page.js"))).toBe("one\ntwo\n");
    expect(text(files.get("notes.md"))).toBe("a\nb");
    expect([...files.get("icon.png")!]).toEqual([...binary]);
  });

  it("makes the same bytes from the same files, whenever it runs", () => {
    const root = makeFolder({ "manifest.json": "{}", "page/main.js": "go();" });
    const first = zipFolder(root, "", []);
    expect(zipFolder(root, "", []).equals(first)).toBe(true);
    // Every entry is dated 2026-12-12 00:00, as an MS-DOS date and time.
    const view = new DataView(first.buffer, first.byteOffset, first.byteLength);
    expect(view.getUint16(10, true)).toBe(0);
    expect(view.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (12 << 5) | 12);
  });
});
