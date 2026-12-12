// The page scripts' types are global declarations, not a module, so they can't be imported.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../../../extensions/chrome/globals.d.ts" />
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// A string, not new URL(...): in the jsdom environment URL is jsdom's, which Node's file helpers don't accept.
const pageDir = join(dirname(fileURLToPath(import.meta.url)), "../../../../extensions/chrome/page");

/** Runs the extension's page scripts in the test's window, the way Chrome runs them in a tab, and returns what they share. */
export function loadPageScripts(...names: string[]): TableExportApi {
  for (const name of names) {
    // Indirect eval runs the file as a classic script in the global scope, like a file Chrome injects.
    (0, eval)(readFileSync(join(pageDir, `${name}.js`), "utf8"));
  }
  return globalThis.TableExport;
}

/** Forgets the page scripts, so the next test loads them afresh. */
export function resetPageScripts(): void {
  delete (globalThis as { TableExport?: unknown }).TableExport;
}
