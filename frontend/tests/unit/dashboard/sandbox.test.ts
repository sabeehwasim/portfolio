// @vitest-environment node
import { count, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { orders, products, sandboxes } from "@/db/schema";
import { generateStore } from "@/features/dashboard/generator";
import { createSandbox, findLiveSandbox, hasRoomForCopy } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-11T17:00:00Z");
const DAY = 86_400_000;
const GB = 1024 ** 3;

/** Every dashboard table's size on disk, keys and indexes included. */
async function dashboardBytes(db: Db): Promise<number> {
  const [row] = await db
    .select({
      bytes: sql<number>`sum(pg_total_relation_size(format('%I.%I', schemaname, tablename)::regclass))::float8`.mapWith(
        Number,
      ),
    })
    .from(sql`pg_tables`)
    .where(sql`schemaname = 'dashboard'`);
  return row.bytes;
}

describe("demo copies in the database", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("makes a ready copy of the generated store", async () => {
    const id = await createSandbox(db, NOW);
    const [productRows] = await db.select({ n: count() }).from(products).where(eq(products.sandboxId, id));
    const [orderRows] = await db.select({ n: count() }).from(orders).where(eq(orders.sandboxId, id));
    expect(productRows.n).toBe(40);
    expect(orderRows.n).toBe(generateStore(NOW).orders.length);
    expect(await findLiveSandbox(db, id, NOW)).toEqual({ id, createdAt: NOW });
  });

  it("keeps each copy at or under 300 KB, keys and indexes included", async () => {
    await createSandbox(db, NOW);
    const before = await dashboardBytes(db);
    await createSandbox(db, NOW);
    expect((await dashboardBytes(db)) - before).toBeLessThanOrEqual(300 * 1024);
  });

  it("gives each new copy a later id, so its rows go to the end of every index", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await createSandbox(db, NOW));
    expect(ids).toEqual([...ids].sort());
    expect(ids.filter((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toEqual([]);
  });

  it("treats a half-made copy as missing", async () => {
    const [{ id }] = await db.insert(sandboxes).values({ createdAt: NOW }).returning({ id: sandboxes.id });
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
    // A day later both copies have expired, so they no longer count.
    expect(await hasRoomForCopy(db, new Date(NOW.getTime() + DAY), { maxBytes: 10 * GB, maxCopies: 0 })).toBe(true);
  });
});
