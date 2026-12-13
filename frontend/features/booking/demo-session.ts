import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type Db, getDb } from "@/db/client";
import { sessionSecret, verifySandboxCookie } from "@/lib/signed-id";
import { findLiveSandbox } from "./sandbox";
import { BOOKING_COOKIE } from "./session";

/** Where the visitor stands: no copy yet, a copy that has gone, or a copy to work in. */
export type DemoSession =
  | { state: "none" }
  | { state: "expired" }
  | { state: "live"; sandboxId: string; createdAt: Date };

/**
 * The visitor's copy for this request. Nothing past `io()` runs while a page is prerendered, at build time or for a
 * prefetch (which may see the cookie), and the database is asked only when the cookie carries a valid signature.
 * Cached for the request: the top bar and the page share one lookup and one `now`.
 */
export const getDemoContext = cache(async (): Promise<{ session: DemoSession; db: Db | null; now: Date }> => {
  const value = (await cookies()).get(BOOKING_COOKIE)?.value;
  await io();
  const now = new Date();
  const sandboxId = value ? verifySandboxCookie(value, sessionSecret()) : null;
  if (!sandboxId) return { session: { state: "none" }, db: null, now };
  const db = getDb();
  const live = await findLiveSandbox(db, sandboxId, now);
  return { session: live ? { state: "live", sandboxId, createdAt: live.createdAt } : { state: "expired" }, db, now };
});

/** For pages inside the demo: the live copy, or back to the start (or expired) card on `/booking/demo`. */
export async function requireLiveCopy(): Promise<{ db: Db; sandboxId: string; createdAt: Date; now: Date }> {
  const { session, db, now } = await getDemoContext();
  if (session.state !== "live" || !db) redirect("/booking/demo");
  return { db, sandboxId: session.sandboxId, createdAt: session.createdAt, now };
}
