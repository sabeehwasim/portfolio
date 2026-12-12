/**
 * The WordPress Playground blueprint for the Opening Hours demo: a bakery's site with the plugin installed and set
 * up, a "Visit us" page showing it, and the visitor logged in as its admin. The portfolio's demo installs the plugin
 * from the public repo at the deployed commit; the local tests mount the plugin folder instead.
 *
 * No "@/" imports, so Node scripts and the Playwright configs can load this file too.
 */

export type PluginSource = { kind: "git"; ref: string; refType: "commit" | "branch" } | { kind: "mounted" };

const REPO = "https://github.com/sabeehwasim/portfolio";

/** The commit Vercel built, so the demo runs the plugin as deployed; else the main branch. */
export function pluginSource(env: Record<string, string | undefined>): PluginSource {
  const sha = env.VERCEL_GIT_COMMIT_SHA;
  return sha && /^[0-9a-f]{40}$/.test(sha)
    ? { kind: "git", ref: sha, refType: "commit" }
    : { kind: "git", ref: "main", refType: "branch" };
}

// Saves the bakery's hours (closed on Mondays; special days 3 and 10 days from today in the site's timezone) and its
// made-up address, and adds the "Visit us" page: the status block, a paragraph, the hours block, then the shortcodes
// in classic content.
const SETUP = `<?php
require_once '/wordpress/wp-load.php';

$today = new DateTimeImmutable('today', wp_timezone());
$in = function (int $days) use ($today): string {
    return $today->modify("+$days days")->format('Y-m-d');
};
$weekday = [['07:30', '16:00']];
update_option('sw_opening_hours', [
    'week' => [
        'mon' => [],
        'tue' => $weekday,
        'wed' => $weekday,
        'thu' => $weekday,
        'fri' => $weekday,
        'sat' => [['08:00', '14:00']],
        'sun' => [['09:00', '13:00']],
    ],
    'special' => [
        ['date' => $in(3), 'label' => 'Oven repairs', 'ranges' => []],
        ['date' => $in(10), 'label' => 'Late opening for the street fair', 'ranges' => [['07:30', '20:00']]],
    ],
    'business_name' => '',
    'business_type' => 'Bakery',
    'address' => ['street' => '1 Larder Lane', 'locality' => 'Exampleton', 'region' => '', 'postcode' => '', 'country' => 'GB'],
    'structured_data' => true,
]);

wp_insert_post([
    'post_type' => 'page',
    'post_status' => 'publish',
    'post_title' => 'Visit us',
    'post_name' => 'visit-us',
    'post_content' => '<!-- wp:sw-opening-hours/status /-->

<!-- wp:paragraph -->
<p>Fresh bread from half past seven, cakes all day and coffee to take away. The hours below are kept up to date, including the days we close for repairs.</p>
<!-- /wp:paragraph -->

<!-- wp:sw-opening-hours/hours /-->

<!-- wp:heading -->
<h2 class="wp-block-heading">The same, from shortcodes</h2>
<!-- /wp:heading -->

[open_now]

[opening_hours special_days="no"]',
]);
`;

export function demoBlueprint(source: PluginSource): Record<string, unknown> {
  const plugin =
    source.kind === "git"
      ? {
          step: "installPlugin",
          pluginData: {
            resource: "git:directory",
            url: REPO,
            ref: source.ref,
            refType: source.refType,
            path: "wordpress/sw-opening-hours",
          },
          options: { activate: true, targetFolderName: "sw-opening-hours" },
        }
      : { step: "activatePlugin", pluginPath: "sw-opening-hours/sw-opening-hours.php" };
  return {
    landingPage: "/visit-us/",
    login: true,
    preferredVersions: { php: "8.3", wp: "latest" },
    steps: [
      plugin,
      {
        step: "setSiteOptions",
        options: {
          blogname: "Larder Lane Bakery (demo)",
          blogdescription: "Bread, cakes and coffee on Larder Lane",
          timezone_string: "Europe/London",
          time_format: "H:i",
        },
      },
      { step: "runPHP", code: SETUP },
    ],
  };
}

/** Playground reads a blueprint from the link's fragment, which never reaches a server. */
export function playgroundUrl(blueprint: object): string {
  return `https://playground.wordpress.net/#${encodeURIComponent(JSON.stringify(blueprint))}`;
}
