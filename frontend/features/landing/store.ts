import { count, eq, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { landingSignups } from "@/db/schema";
import type { NightlyJob } from "@/lib/nightly";
import { type Bakes, type Jar, type SignupInput, type SignupReceipt, maskEmail } from "./signup";

/** Sign-ups the demo's table holds at most, so a flood from many networks still can't fill the database. */
export const WAITLIST_CAPACITY = 2_000;

const DAY_MS = 24 * 3600 * 1000;

export type SaveResult =
  | { status: "saved"; id: string; receipt: SignupReceipt }
  | { status: "exists"; id: string; receipt: SignupReceipt }
  | { status: "full" };

type Row = typeof landingSignups.$inferSelect;

function receiptOf(row: Row): SignupReceipt {
  return {
    firstName: row.firstName,
    emailMasked: row.emailMasked,
    jar: row.jar as Jar,
    bakes: row.bakes as Bakes,
    note: row.note,
  };
}

/**
 * Stores a sign-up under its email key. One row per key: a repeat is reported with the row already there, for the
 * caller to decide what the visitor may see of it.
 */
export async function saveSignup(db: Db, input: SignupInput, key: string): Promise<SaveResult> {
  const [{ rows }] = await db.select({ rows: count() }).from(landingSignups);
  if (rows >= WAITLIST_CAPACITY) return { status: "full" };

  const [saved] = await db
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
    .returning();
  if (saved) return { status: "saved", id: saved.id, receipt: receiptOf(saved) };

  const [existing] = await db.select().from(landingSignups).where(eq(landingSignups.emailKey, key));
  return { status: "exists", id: existing.id, receipt: receiptOf(existing) };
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
