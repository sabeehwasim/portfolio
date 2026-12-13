// @vitest-environment node
import { count, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { appointments, bookingSandboxes, emails, services } from "@/db/schema";
import { generateStudio } from "@/features/booking/generator";
import { createSandbox, findLiveSandbox, hasRoomForCopy } from "@/features/booking/sandbox";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z");
const DAY = 86_400_000;
const GB = 1024 ** 3;

/** Every booking table's size on disk, keys and indexes included. */
async function bookingBytes(db: Db): Promise<number> {
  const [row] = await db
    .select({
      bytes: sql<number>`sum(pg_total_relation_size(format('%I.%I', schemaname, tablename)::regclass))::float8`.mapWith(
        Number,
      ),
    })
    .from(sql`pg_tables`)
    .where(sql`schemaname = 'booking'`);
  return row.bytes;
}

describe("booking copies in the database", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("makes a ready copy of the generated studio", async () => {
    const id = await createSandbox(db, NOW);
    const generated = generateStudio(NOW);
    const countOf = async (table: typeof services | typeof appointments | typeof emails) =>
      (await db.select({ n: count() }).from(table).where(eq(table.sandboxId, id)))[0].n;
    expect(await countOf(services)).toBe(8);
    expect(await countOf(appointments)).toBe(generated.appointments.length);
    expect(await countOf(emails)).toBe(8);
    expect(await findLiveSandbox(db, id, NOW)).toEqual({ id, createdAt: NOW });
  });

  it("keeps each copy at or under 200 KB, keys and indexes included", async () => {
    await createSandbox(db, NOW);
    const before = await bookingBytes(db);
    await createSandbox(db, NOW);
    expect((await bookingBytes(db)) - before).toBeLessThanOrEqual(200 * 1024);
  });

  it("gives each new copy a later id", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await createSandbox(db, NOW));
    expect(ids).toEqual([...ids].sort());
  });

  it("treats a half-made copy as missing", async () => {
    const [{ id }] = await db.insert(bookingSandboxes).values({ createdAt: NOW }).returning({ id: bookingSandboxes.id });
    expect(await findLiveSandbox(db, id, NOW)).toBeNull();
  });

  it("treats a copy as expired 24 hours after it was made", async () => {
    const id = await createSandbox(db, NOW);
    expect(await findLiveSandbox(db, id, new Date(NOW.getTime() + DAY - 1000))).not.toBeNull();
    expect(await findLiveSandbox(db, id, new Date(NOW.getTime() + DAY))).toBeNull();
  });

  it("ignores ids that are not uuids", async () => {
    expect(await findLiveSandbox(db, "1 or 1=1", NOW)).toBeNull();
  });

  it("says there is no room at the size cap or past the copy cap", async () => {
    expect(await hasRoomForCopy(db, NOW, { maxBytes: 1, maxCopies: 2000 })).toBe(false);
    await createSandbox(db, NOW);
    await createSandbox(db, NOW);
    expect(await hasRoomForCopy(db, NOW, { maxBytes: 10 * GB, maxCopies: 1 })).toBe(false);
    expect(await hasRoomForCopy(db, NOW, { maxBytes: 10 * GB, maxCopies: 2 })).toBe(true);
    expect(await hasRoomForCopy(db, new Date(NOW.getTime() + DAY), { maxBytes: 10 * GB, maxCopies: 0 })).toBe(true);
  });
});
