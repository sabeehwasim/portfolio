// @vitest-environment node
import { describe, expect, it } from "vitest";
import { demoBlueprint, playgroundUrl, pluginSource } from "@/features/wordpress/blueprint";

const SHA = "3f9c2b7e1d4a5c6b8e9f0a1b2c3d4e5f6a7b8c9d";
type Step = Record<string, unknown>;
const steps = (blueprint: Record<string, unknown>) => blueprint.steps as Step[];

describe("the WordPress demo's blueprint", () => {
  it("installs the plugin from the repo at the deployed commit", () => {
    const source = pluginSource({ VERCEL_GIT_COMMIT_SHA: SHA });
    expect(source).toEqual({ kind: "git", ref: SHA, refType: "commit" });
    expect(steps(demoBlueprint(source))[0]).toEqual({
      step: "installPlugin",
      pluginData: {
        resource: "git:directory",
        url: "https://github.com/sabeehwasim/portfolio",
        ref: SHA,
        refType: "commit",
        path: "wordpress/sw-opening-hours",
      },
      options: { activate: true, targetFolderName: "sw-opening-hours" },
    });
  });

  it("uses the main branch when there's no deployed commit", () => {
    for (const sha of [undefined, "", "3f9c2b7", "main", `${SHA}; echo`]) {
      expect(pluginSource({ VERCEL_GIT_COMMIT_SHA: sha }), String(sha)).toEqual({ kind: "git", ref: "main", refType: "branch" });
    }
    const pluginData = steps(demoBlueprint(pluginSource({})))[0].pluginData as Step;
    expect(pluginData.ref).toBe("main");
    expect(pluginData.refType).toBe("branch");
  });

  it("activates the mounted plugin for local runs", () => {
    expect(steps(demoBlueprint({ kind: "mounted" }))[0]).toEqual({
      step: "activatePlugin",
      pluginPath: "sw-opening-hours/sw-opening-hours.php",
    });
  });

  it("sets up the bakery and lands on its Visit us page", () => {
    const blueprint = demoBlueprint({ kind: "mounted" });
    expect(blueprint.landingPage).toBe("/visit-us/");
    expect(blueprint.login).toBe(true);
    expect(blueprint.preferredVersions).toEqual({ php: "8.3", wp: "latest" });
    const [, options, php] = steps(blueprint);
    expect(options).toEqual({
      step: "setSiteOptions",
      options: {
        blogname: "Larder Lane Bakery (demo)",
        blogdescription: "Bread, cakes and coffee on Larder Lane",
        timezone_string: "Europe/London",
        time_format: "H:i",
      },
    });
    expect(php.step).toBe("runPHP");
    const code = php.code as string;
    expect(code.startsWith("<?php")).toBe(true);
    for (const part of [
      "require_once '/wordpress/wp-load.php';",
      "'business_type' => 'Bakery'",
      "'business_name' => ''",
      "'mon' => []",
      "['07:30', '16:00']",
      "'sat' => [['08:00', '14:00']]",
      "'sun' => [['09:00', '13:00']]",
      "'label' => 'Oven repairs', 'ranges' => []",
      "'label' => 'Late opening for the street fair', 'ranges' => [['07:30', '20:00']]",
      "wp_timezone()",
      "'post_name' => 'visit-us'",
      "'post_title' => 'Visit us'",
      "<!-- wp:sw-opening-hours/status /-->",
      "<!-- wp:sw-opening-hours/hours /-->",
      "The same, from shortcodes",
      "[open_now]",
      '[opening_hours special_days="no"]',
    ]) {
      expect(code, part).toContain(part);
    }
  });

  it("encodes the blueprint into the Playground link", () => {
    const blueprint = demoBlueprint(pluginSource({ VERCEL_GIT_COMMIT_SHA: SHA }));
    const url = playgroundUrl(blueprint);
    expect(url.startsWith("https://playground.wordpress.net/#")).toBe(true);
    expect(JSON.parse(decodeURIComponent(url.split("#")[1]))).toEqual(blueprint);
  });
});
