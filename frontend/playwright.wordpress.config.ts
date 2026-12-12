import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { demoBlueprint } from "./features/wordpress/blueprint";

/**
 * The WordPress plugin's browser tests (`npm run test:e2e:wordpress`) and captures, against a local WordPress from
 * WordPress Playground's command-line server, on PHP 7.4 (the plugin's minimum) and set up by the demo's blueprint.
 *
 * The server mounts a copy of the plugin folder, read-write, so WordPress never touches the source. The copy lives
 * outside test-results/, which Playwright empties before it starts the server.
 */
const SITE = join(__dirname, "node_modules/.cache/wordpress-e2e");
const PLUGIN = join(SITE, "sw-opening-hours").replaceAll("\\", "/");
const BLUEPRINT = join(SITE, "blueprint.json").replaceAll("\\", "/");
export const WORDPRESS_URL = "http://127.0.0.1:9400";

/**
 * Test-only, never in the demo: a stand-in for a translation plugin. `?lang=fr` renders a page in French, Monday's
 * French name stands in for WordPress's translations, and an empty fr_FR.mo makes French count as installed, so the
 * plugin's endpoints may switch to it. A test can then see which language the hours came back in. Also a page with
 * only the badge, which asks the status endpoint rather than the hours endpoint.
 */
const LANGUAGE_STAND_IN = `<?php
add_filter('locale', function ($locale) {
    return isset($_GET['lang']) && $_GET['lang'] === 'fr' ? 'fr_FR' : $locale;
});
add_filter('gettext', function ($translation, $text) {
    return $text === 'Monday' && determine_locale() === 'fr_FR' ? 'lundi' : $translation;
}, 10, 2);
`;
const BADGE_ONLY_PAGE = `<?php
require_once '/wordpress/wp-load.php';
wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Open now', 'post_name' => 'open-now',
    'post_content' => '<!-- wp:sw-opening-hours/status /-->']);
`;

function testBlueprint(): Record<string, unknown> {
  const blueprint = demoBlueprint({ kind: "mounted" });
  return {
    ...blueprint,
    steps: [
      ...(blueprint.steps as object[]),
      { step: "mkdir", path: "/wordpress/wp-content/mu-plugins" },
      { step: "writeFile", path: "/wordpress/wp-content/mu-plugins/e2e-language.php", data: LANGUAGE_STAND_IN },
      { step: "mkdir", path: "/wordpress/wp-content/languages" },
      { step: "writeFile", path: "/wordpress/wp-content/languages/fr_FR.mo", data: "" },
      { step: "runPHP", code: BADGE_ONLY_PAGE },
    ],
  };
}

// Workers load this file too; only the runner prepares the site, before it starts the server.
if (!process.env.TEST_WORKER_INDEX) {
  rmSync(SITE, { recursive: true, force: true });
  mkdirSync(SITE, { recursive: true });
  cpSync(join(__dirname, "../wordpress/sw-opening-hours"), PLUGIN, { recursive: true });
  writeFileSync(BLUEPRINT, JSON.stringify(testBlueprint(), null, 2));
}

export default defineConfig({
  testDir: "./e2e-wordpress",
  // One WordPress, whose settings the tests change: one test at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Every page load runs WordPress in PHP compiled to WebAssembly: a few seconds each, several per test.
  timeout: 120_000,
  // So does every answer a page waits for, such as the block editor's preview of a block, which queues behind the
  // editor's own requests: give each the time of a round trip on a busy machine, not the default 5 s.
  expect: { timeout: 15_000 },
  use: { ...devices["Desktop Chrome"], baseURL: WORDPRESS_URL, trace: "retain-on-failure" },
  projects: [
    { name: "e2e", testMatch: /\.spec\.ts$/ },
    // Each capture opens its own browser at the size its picture needs.
    { name: "capture", testMatch: /\.capture\.ts$/ },
  ],
  webServer: {
    // Started again, up to three times, if it stops before it's ready: a first start downloads WordPress (CI keeps
    // the download between runs, in ~/.wordpress-playground), and a download can fail.
    command: `node scripts/start-until-ready.mjs "WordPress is running" 3 -- node node_modules/@wp-playground/cli/cli.js server --port 9400 --php 7.4 --login --mount-dir "${PLUGIN}" /wordpress/wp-content/plugins/sw-opening-hours --blueprint "${BLUEPRINT}"`,
    // Not a URL check: --login answers a request without its cookie with a redirect that sets it, and Playwright's
    // check follows redirects without keeping cookies, round and round. The server says when it's ready.
    wait: { stdout: /Ready! WordPress is running/, stderr: /Ready! WordPress is running/ },
    // The first run downloads WordPress.
    timeout: 300_000,
  },
});
