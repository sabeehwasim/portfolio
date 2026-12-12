// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createNodeFsMountHandler, loadNodeRuntime } from "@php-wasm/node";
import { PHP } from "@php-wasm/universal";
import { beforeAll, describe, expect, it } from "vitest";

/** The repo's wordpress/ folder: the plugin and its tests. */
const WORDPRESS = join(dirname(fileURLToPath(import.meta.url)), "../../../../wordpress");
const TESTS = join(WORDPRESS, "tests");

type Results = { php: string; passed: string[]; failed: { name: string; message: string }[] };

/** How many test functions the PHP test files declare, so one that never ran can't go unnoticed. */
function declaredTests(): number {
  return readdirSync(TESTS)
    .filter((name) => name.endsWith("Test.php"))
    .map((name) => readFileSync(join(TESTS, name), "utf8").match(/^function test_/gm)?.length ?? 0)
    .reduce((sum, count) => sum + count, 0);
}

// The plugin supports PHP 7.4 and later: the oldest and the newest common versions run the same tests.
describe.each(["7.4", "8.3"] as const)("the plugin's PHP tests on PHP %s", (version) => {
  let results: Results;

  beforeAll(async () => {
    const php = new PHP(await loadNodeRuntime(version, { emscriptenOptions: { processId: 1 } }));
    try {
      php.mkdir("/src");
      await php.mount("/src", createNodeFsMountHandler(WORDPRESS));
      const response = await php.runStream({ scriptPath: "/src/tests/run.php" });
      const [stdout, stderr] = await Promise.all([response.stdoutText, response.stderrText]);
      try {
        results = JSON.parse(stdout) as Results;
      } catch {
        throw new Error(`run.php didn't print its results.\nstdout: ${stdout}\nstderr: ${stderr}`);
      }
    } finally {
      php.exit();
    }
  });

  it(`runs on PHP ${version}`, () => {
    expect(results.php.startsWith(`${version}.`)).toBe(true);
  });

  const declared = declaredTests();

  it(`passes all ${declared} tests`, () => {
    expect(results.failed).toEqual([]);
    expect(results.passed.length).toBeGreaterThanOrEqual(declared);
  });
});
