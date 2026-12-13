import { createHash, timingSafeEqual } from "node:crypto";
import { lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { purgeOldBookingSandboxes } from "@/features/booking/sandbox";
import { purgeOldDashboardSandboxes } from "@/features/dashboard/sandbox";
import { clearFormsSheet } from "@/features/forms/nightly";
import { purgeLandingSignups } from "@/features/landing/store";
import { purgeScraperPages } from "@/features/scraper/purge";

/** A cleanup step run once a night. Returns how many rows it removed. */
export type NightlyJob = { name: string; run(db: Db, now: Date): Promise<number> };

export type NightlyResult = { name: string; removed?: number; error?: string };

const DAY_MS = 24 * 3600 * 1000;

export const purgeOldRateLimits: NightlyJob = {
  name: "purge-old-rate-limits",
  async run(db, now) {
    const cutoff = new Date(now.getTime() - DAY_MS);
    // `returning` gives the same count on every driver; rowCount does not.
    const removed = await db
      .delete(rateLimits)
      .where(lt(rateLimits.windowStart, cutoff))
      .returning({ key: rateLimits.key });
    return removed.length;
  },
};

/** Every project's nightly cleanup. Later milestones add their own jobs here. */
export const NIGHTLY_JOBS: NightlyJob[] = [
  purgeOldRateLimits,
  purgeOldDashboardSandboxes,
  purgeOldBookingSandboxes,
  purgeLandingSignups,
  purgeScraperPages,
  clearFormsSheet,
];

/** Runs the jobs in order. A job that fails is reported and the rest still run. */
export async function runNightlyJobs(db: Db, jobs: NightlyJob[], now: Date): Promise<NightlyResult[]> {
  const results: NightlyResult[] = [];
  for (const job of jobs) {
    try {
      results.push({ name: job.name, removed: await job.run(db, now) });
    } catch (error) {
      results.push({ name: job.name, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/** True only for `Bearer <secret>` with a non-empty secret. Hashing first keeps the compare constant-time. */
export function isAuthorizedCron(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || authHeader === null) return false;
  return timingSafeEqual(digest(authHeader), digest(`Bearer ${secret}`));
}
