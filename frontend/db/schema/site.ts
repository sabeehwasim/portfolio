import { integer, pgSchema, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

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
