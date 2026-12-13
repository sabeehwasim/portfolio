import type { Db } from "@/db/client";
import { checkRateLimit } from "@/lib/rate-limit";
import { BOOKING_LIMITS } from "./limits";
import { createSandbox, deleteSandbox, findLiveSandbox, hasRoomForCopy, type StorageLimits } from "./sandbox";

/** A link a result offers, such as "See that day" after closing a day with bookings. */
export type ActionLink = { href: string; label: string };

/** What a demo action tells the screen: done, a problem with the input, try later, or start again. */
export type ActionResult =
  | { status: "ok"; message: string; link?: ActionLink }
  /** `field` names the form field the problem is in, when there is one ("name", "hours-2"). */
  | { status: "invalid"; message: string; field?: string; link?: ActionLink }
  | { status: "busy" }
  | { status: "expired" };

export type CopyOptions = { currentId: string | null; visitorKey: string; now: Date; storage?: StorageLimits };
export type CopyResult = { status: "ready"; sandboxId: string } | { status: "busy" };

/** The visitor's live copy if they have one; otherwise a new copy, if the limits and storage allow. */
export async function openCopy(db: Db, options: CopyOptions): Promise<CopyResult> {
  if (options.currentId) {
    const live = await findLiveSandbox(db, options.currentId, options.now);
    if (live) return { status: "ready", sandboxId: live.id };
  }
  return startCopy(db, options);
}

/**
 * Swaps the visitor's copy for a fresh one. The room check leaves the old copy out, and the old copy goes only once
 * the limits and storage have said yes, so a refused reset leaves it as it was.
 */
export async function resetCopy(db: Db, options: CopyOptions): Promise<CopyResult> {
  return startCopy(db, options, options.currentId ?? undefined);
}

async function startCopy(db: Db, { visitorKey, now, storage }: CopyOptions, replacing?: string): Promise<CopyResult> {
  const { allowed } = await checkRateLimit(db, { ...BOOKING_LIMITS.start, clientKey: visitorKey, now });
  if (!allowed) return { status: "busy" };
  if (!(await hasRoomForCopy(db, now, storage, replacing))) return { status: "busy" };
  if (replacing) await deleteSandbox(db, replacing);
  return { status: "ready", sandboxId: await createSandbox(db, now) };
}

/**
 * Runs `change` on the visitor's copy and returns what it returns: "expired" instead when the copy is gone or too
 * old, "busy" when the copy has used up its hourly limit for this kind of action.
 */
export async function runInCopy<T>(
  db: Db,
  { sandboxId, now, limit }: { sandboxId: string | null; now: Date; limit: "change" | "calendar" },
  change: (sandboxId: string) => Promise<T>,
): Promise<T | { status: "expired" } | { status: "busy" }> {
  if (!sandboxId || !(await findLiveSandbox(db, sandboxId, now))) return { status: "expired" };
  const { allowed } = await checkRateLimit(db, { ...BOOKING_LIMITS[limit], clientKey: sandboxId, now });
  if (!allowed) return { status: "busy" };
  return change(sandboxId);
}
