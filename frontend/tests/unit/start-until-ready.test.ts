// @vitest-environment node
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../../scripts/start-until-ready.mjs");

let folder = "";
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
  folder = "";
});

/**
 * A stand-in server that counts its starts in a file. The first `failures` starts stop before they're ready; after
 * that it says "Ready! Serving", then stops on its own with `exitCode`.
 */
function fakeServer(failures: number, exitCode = 0): { path: string; starts: () => number } {
  folder = mkdtempSync(join(tmpdir(), "start-until-ready-"));
  const counter = join(folder, "starts.txt");
  const path = join(folder, "server.mjs");
  writeFileSync(
    path,
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";
const counter = ${JSON.stringify(counter)};
const starts = (existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0) + 1;
writeFileSync(counter, String(starts));
if (starts <= ${failures}) {
  console.error("Download failed");
  process.exit(1);
}
console.log("Starting...");
setTimeout(() => console.log("Ready! Serving"), 50);
setTimeout(() => process.exit(${exitCode}), 300);
`,
  );
  return { path, starts: () => Number(readFileSync(counter, "utf8")) };
}

function run(attempts: number, server: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, "Ready!", String(attempts), "--", process.execPath, server]);
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => resolve({ code, output }));
  });
}

describe("start-until-ready", () => {
  it("starts the server again when it stops before it's ready, and passes its output through", async () => {
    const server = fakeServer(2);
    const { code, output } = await run(3, server.path);
    expect(server.starts()).toBe(3);
    expect(output.match(/Download failed/g)).toHaveLength(2);
    expect(output).toContain("Ready! Serving");
    expect(code).toBe(0);
  });

  it("gives up after its attempts, failing as the server failed", async () => {
    const server = fakeServer(5);
    const { code, output } = await run(2, server.path);
    expect(server.starts()).toBe(2);
    expect(output).not.toContain("Ready!");
    expect(code).toBe(1);
  });

  it("doesn't start a server again once it was ready: it stops with the server's exit code", async () => {
    const server = fakeServer(0, 3);
    const { code } = await run(3, server.path);
    expect(server.starts()).toBe(1);
    expect(code).toBe(3);
  });
});
