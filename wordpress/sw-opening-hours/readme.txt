=== Opening Hours ===
Tags: opening hours, business hours, open now, local business, schema
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Set your weekly hours and special days, show them with a block or shortcode, and tell visitors whether you're open right now.

== Description ==

Opening Hours is for shops, cafés and salons that want their hours on their own site, and right on the day.

* **Your week**: each day closed, or open with one or two times (for a lunch break). A time can run past midnight, such as 18:00 to 02:00.
* **Special days**: bank holidays, stocktakes, late openings. Closed, or open with their own hours. Days that have passed are removed when you next save.
* **Opening hours block**, or `[opening_hours]`: the week from Monday with today marked, then the special days in the next 30 days. It checks again in the visitor's browser too, so a cached page marks the right day.
* **Open now block**, or `[open_now]`: "Open now · closes at 17:30", "Closed · opens at 08:00 tomorrow", "Closed today: Stocktake · opens at 09:00 on Thursday". It checks again in the visitor's browser, so a cached page doesn't say you're open after you've closed.
* **Search engines**: pages that show the hours also give them to search engines as structured data (schema.org), special days included, once you add your street address and town. You can turn this off.

It uses the timezone and time format from Settings → General, and your hours stay put when the clocks change in spring and autumn.

== Installation ==

1. In Plugins → Add New Plugin → Upload Plugin, upload the zip, then activate the plugin.
2. Set your hours in Settings → Opening hours.
3. Add the Opening hours and Open now blocks to a page, or use the shortcodes.

== Frequently Asked Questions ==

= Can I show the hours without the special days? =

Yes: turn off "Show special days" in the block's settings, or use `[opening_hours special_days="no"]`.

= Do the blocks work with page caching? =

Yes. A cached page first shows what was true when it was cached. Then, as the page loads and every five minutes while it stays open, it asks once for what's true now, in the page's language: `/wp-json/opening-hours/v1/hours` for today's hours, the special days coming up and the badge, or `/wp-json/opening-hours/v1/status` on a page with only the badge.

= What does deleting the plugin remove? =

Its one setting, `sw_opening_hours`.

== Changelog ==

= 1.0.0 =
* First release.
