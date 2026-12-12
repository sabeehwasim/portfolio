import { randomBytes } from "node:crypto";
import { and, count, eq, gt, isNotNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, orders, products, sandboxes } from "@/db/schema";
import type { NightlyJob } from "@/lib/nightly";
import { generateStore } from "./generator";
import { isUuid } from "./session";

/** A copy lives for 24 hours from when it was made. */
export const COPY_LIFETIME_MS = 86_400_000;

/**
 * The storage guard. Neon Free stops writes at 1 GB, so no new copies from 800 MB on, or past 2,000 live
 * copies (about 600 MB at 300 KB each).
 */
export const STORAGE_LIMITS = { maxBytes: 800 * 1024 * 1024, maxCopies: 2000 };
export type StorageLimits = { maxBytes: number; maxCopies: number };

let lastIdMs = 0;

/**
 * A time-ordered UUID (version 7): a 48-bit millisecond clock, then random bits. Every key in the dashboard
 * tables starts with the copy's id, so a later id puts a new copy's rows at the end of each index, where
 * pages fill up, instead of splitting pages half-empty in the middle (random ids cost a copy up to 50% more).
 */
export function newSandboxId(): string {
  lastIdMs = Math.max(Date.now(), lastIdMs + 1);
  const bytes = randomBytes(16);
  bytes.writeUIntBE(lastIdMs, 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Makes a visitor's copy of a freshly generated store. Neon's HTTP driver has no transactions, so the copy
 * only counts as ready once every row is in; a copy that fails halfway is never used and is purged tonight.
 */
export async function createSandbox(db: Db, now: Date): Promise<string> {
  const store = generateStore(now);
  const id = newSandboxId();
  await db.insert(sandboxes).values({ id, createdAt: now });
  await db.insert(products).values(store.products.map((p) => ({ ...p, sandboxId: id })));
  await db.insert(orders).values(store.orders.map((o) => ({ ...o, sandboxId: id })));
  await db.insert(orderItems).values(store.items.map((i) => ({ ...i, sandboxId: id })));
  await db.update(sandboxes).set({ readyAt: now }).where(eq(sandboxes.id, id));
  return id;
}

/** The copy, if it is ready and was made less than 24 hours before `now`. */
export async function findLiveSandbox(
  db: Db,
  id: string,
  now: Date,
): Promise<{ id: string; createdAt: Date } | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ id: sandboxes.id, createdAt: sandboxes.createdAt })
    .from(sandboxes)
    .where(
      and(
        eq(sandboxes.id, id),
        isNotNull(sandboxes.readyAt),
        gt(sandboxes.createdAt, new Date(now.getTime() - COPY_LIFETIME_MS)),
      ),
    );
  return row ?? null;
}

export async function deleteSandbox(db: Db, id: string): Promise<void> {
  if (!isUuid(id)) return;
  await db.delete(sandboxes).where(eq(sandboxes.id, id));
}

/**
 * False when the database is at its size cap or more copies than the cap are live. A reset leaves out the copy it
 * is about to replace, so it can check for room before deleting anything.
 */
export async function hasRoomForCopy(
  db: Db,
  now: Date,
  limits: StorageLimits = STORAGE_LIMITS,
  replacing?: string,
): Promise<boolean> {
  const live = gt(sandboxes.createdAt, new Date(now.getTime() - COPY_LIFETIME_MS));
  const [row] = await db
    .select({
      bytes: sql<number>`pg_database_size(current_database())::float8`.mapWith(Number),
      copies: count(),
    })
    .from(sandboxes)
    .where(replacing ? and(live, ne(sandboxes.id, replacing)) : live);
  return row.bytes < limits.maxBytes && row.copies <= limits.maxCopies;
}

export const purgeOldDashboardSandboxes: NightlyJob = {
  name: "purge-old-dashboard-sandboxes",
  async run(db, now) {
    const cutoff = new Date(now.getTime() - COPY_LIFETIME_MS);
    // Deleting a copy deletes its products, orders and items with it (ON DELETE CASCADE).
    const removed = await db.delete(sandboxes).where(lt(sandboxes.createdAt, cutoff)).returning({ id: sandboxes.id });
    return removed.length;
  },
};
