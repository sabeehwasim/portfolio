import { integer, jsonb, pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** Tables shared by the whole site. Each project gets its own Postgres schema in its milestone. */
export const site = pgSchema("site");

/** One row per (action:client, window). Old windows are purged by the nightly job. */
export const rateLimits = site.table(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);

/**
 * The landing page demo's waitlist. The address itself is never stored: `email_key` is a keyed hash that spots a
 * repeat, and `email_masked` is what the visitor is shown. The nightly job deletes every row each night.
 */
export const landingSignups = site.table("landing_signups", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  firstName: text("first_name").notNull(),
  emailKey: text("email_key").notNull().unique(),
  emailMasked: text("email_masked").notNull(),
  jar: text("jar").notNull(),
  bakes: text("bakes").notNull(),
  note: text("note"),
});

/**
 * The scraper's parsed pages from Books to Scrape, keyed by address. Under an hour old a page is reused; up to 30
 * days old it stands in when the shop doesn't answer. `parser` is the parser version that read it. The Python
 * service writes these rows (backend/app/scraper/cache.py); the nightly job deletes rows older than 30 days.
 */
export const scraperPages = site.table("scraper_pages", {
  url: text("url").primaryKey(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  parser: integer("parser").notNull(),
  data: jsonb("data").notNull(),
});
