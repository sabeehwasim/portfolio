import { and, count, eq, gt, isNotNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  appointments,
  bookingSandboxes,
  closures,
  emails,
  openingHours,
  services,
  staff,
  staffHours,
  staffServices,
} from "@/db/schema";
import type { NightlyJob } from "@/lib/nightly";
import { isUuid } from "@/lib/signed-id";
import { newSandboxId } from "@/lib/uuid7";
import { generateStudio } from "./generator";

/** A copy lives for 24 hours from when it was made. */
export const COPY_LIFETIME_MS = 86_400_000;

/**
 * The storage guard. Neon Free stops writes at 1 GB, so no new copies from 800 MB on (the whole database, the
 * dashboard's copies included), or past 2,000 live booking copies.
 */
export const STORAGE_LIMITS = { maxBytes: 800 * 1024 * 1024, maxCopies: 2000 };
export type StorageLimits = { maxBytes: number; maxCopies: number };

/**
 * Makes a visitor's copy of a freshly generated studio, one statement per table. Neon's HTTP driver has no
 * transactions, so the copy only counts as ready once every row is in; a copy that fails halfway is never used and is
 * purged tonight.
 */
export async function createSandbox(db: Db, now: Date): Promise<string> {
  const studio = generateStudio(now);
  const id = newSandboxId();
  const mine = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, sandboxId: id }));
  await db.insert(bookingSandboxes).values({ id, createdAt: now });
  await db.insert(services).values(mine(studio.services));
  await db.insert(staff).values(mine(studio.staff));
  await db.insert(staffServices).values(mine(studio.staffServices));
  await db.insert(openingHours).values(mine(studio.openingHours));
  await db.insert(staffHours).values(mine(studio.staffHours));
  await db.insert(closures).values(mine(studio.closures));
  await db.insert(appointments).values(mine(studio.appointments));
  await db.insert(emails).values(mine(studio.emails));
  await db.update(bookingSandboxes).set({ readyAt: now }).where(eq(bookingSandboxes.id, id));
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
    .select({ id: bookingSandboxes.id, createdAt: bookingSandboxes.createdAt })
    .from(bookingSandboxes)
    .where(
      and(
        eq(bookingSandboxes.id, id),
        isNotNull(bookingSandboxes.readyAt),
        gt(bookingSandboxes.createdAt, new Date(now.getTime() - COPY_LIFETIME_MS)),
      ),
    );
  return row ?? null;
}

export async function deleteSandbox(db: Db, id: string): Promise<void> {
  if (!isUuid(id)) return;
  await db.delete(bookingSandboxes).where(eq(bookingSandboxes.id, id));
}

/**
 * False when the database is at its size cap or more booking copies than the cap are live. A reset leaves out the
 * copy it is about to replace, so it can check for room before deleting anything.
 */
export async function hasRoomForCopy(
  db: Db,
  now: Date,
  limits: StorageLimits = STORAGE_LIMITS,
  replacing?: string,
): Promise<boolean> {
  const live = gt(bookingSandboxes.createdAt, new Date(now.getTime() - COPY_LIFETIME_MS));
  const [row] = await db
    .select({
      bytes: sql<number>`pg_database_size(current_database())::float8`.mapWith(Number),
      copies: count(),
    })
    .from(bookingSandboxes)
    .where(replacing ? and(live, ne(bookingSandboxes.id, replacing)) : live);
  return row.bytes < limits.maxBytes && row.copies <= limits.maxCopies;
}

export const purgeOldBookingSandboxes: NightlyJob = {
  name: "purge-old-booking-sandboxes",
  async run(db, now) {
    const cutoff = new Date(now.getTime() - COPY_LIFETIME_MS);
    // Deleting a copy deletes every row of it with it (ON DELETE CASCADE).
    const removed = await db
      .delete(bookingSandboxes)
      .where(lt(bookingSandboxes.createdAt, cutoff))
      .returning({ id: bookingSandboxes.id });
    return removed.length;
  },
};
