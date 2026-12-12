import { count, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { landingSignups } from "@/db/schema";
import type { NightlyJob } from "@/lib/nightly";
import { type SignupInput, maskEmail } from "./signup";

/** Sign-ups the demo's table holds at most, so a flood from many networks still can't fill the database. */
export const WAITLIST_CAPACITY = 2_000;

const DAY_MS = 24 * 3600 * 1000;

export type SaveResult = { status: "saved" } | { status: "exists" } | { status: "full" };

/**
 * Stores a sign-up under its email key, one row per key. A repeat leaves the first row as it was and is only reported
 * as existing: nothing of a stored row ever comes back, so no caller can show it to anyone.
 */
export async function saveSignup(db: Db, input: SignupInput, key: string): Promise<SaveResult> {
  const [{ rows }] = await db.select({ rows: count() }).from(landingSignups);
  if (rows >= WAITLIST_CAPACITY) return { status: "full" };

  const saved = await db
    .insert(landingSignups)
    .values({
      firstName: input.firstName,
      emailKey: key,
      emailMasked: maskEmail(input.email),
      jar: input.jar,
      bakes: input.bakes,
      note: input.note,
    })
    .onConflictDoNothing({ target: landingSignups.emailKey })
    .returning({ id: landingSignups.id });
  return saved.length > 0 ? { status: "saved" } : { status: "exists" };
}

export const purgeOldLandingSignups: NightlyJob = {
  name: "purge-landing-signups",
  async run(db, now) {
    const cutoff = new Date(now.getTime() - DAY_MS);
    const removed = await db
      .delete(landingSignups)
      .where(lt(landingSignups.createdAt, cutoff))
      .returning({ id: landingSignups.id });
    return removed.length;
  },
};
