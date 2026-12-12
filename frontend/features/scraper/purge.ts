import { lt } from "drizzle-orm";
import { scraperPages } from "@/db/schema";
import type { NightlyJob } from "@/lib/nightly";

const SAVED_FOR_MS = 30 * 24 * 3600 * 1000;

/** Saved copies of the shop's pages are kept for 30 days (backend/app/scraper/cache.py reads them). */
export const purgeScraperPages: NightlyJob = {
  name: "purge-scraper-pages",
  async run(db, now) {
    const cutoff = new Date(now.getTime() - SAVED_FOR_MS);
    const removed = await db
      .delete(scraperPages)
      .where(lt(scraperPages.fetchedAt, cutoff))
      .returning({ url: scraperPages.url });
    return removed.length;
  },
};
