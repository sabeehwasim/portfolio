// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const EXTENSION = join(dirname(fileURLToPath(import.meta.url)), "../../../../extensions/chrome");

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)]);
}

const textFiles = filesIn(EXTENSION).filter((file) => /\.(js|json|md|svg)$/.test(file));

describe("the extension's files", () => {
  // Chrome refuses a script that isn't UTF-8 or holds a noncharacter such as U+FFFF ("It isn't UTF-8 encoded").
  it.each(textFiles.map((file) => [relative(EXTENSION, file), file]))("%s is UTF-8 that Chrome accepts", (_, file) => {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(file));
    expect(text.match(/[\uFDD0-\uFDEF\uFFFE\uFFFF]/gu) ?? []).toEqual([]);
    expect(text.includes("\uFEFF"), "a byte-order mark inside the file").toBe(false);
  });
});
