// @vitest-environment node
import { and, asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { orders, products } from "@/db/schema";
import { isRunningLow, sellsOutSoon } from "@/features/dashboard/metrics";
import { restockProduct, setOrderStatus } from "@/features/dashboard/mutations";
import { countToPack, getToday } from "@/features/dashboard/queries/today";
import { createSandbox } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

async function stockById(db: Db, sandboxId: string): Promise<Map<number, number>> {
  const rows = await db
    .select({ id: products.id, stock: products.stock })
    .from(products)
    .where(eq(products.sandboxId, sandboxId));
  return new Map(rows.map((row) => [row.id, row.stock]));
}

describe("Today", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("counts the packing queue and lists the 8 oldest", async () => {
    const id = await createSandbox(db, NOW);
    const { toPack } = await getToday(db, id, NOW);

    expect(toPack.count).toBeGreaterThanOrEqual(10);
    expect(toPack.count).toBeLessThanOrEqual(16);
    expect(toPack.overdue).toBe(1);
    expect(toPack.dueToday).toBeGreaterThanOrEqual(1);
    expect(await countToPack(db, id)).toBe(toPack.count);

    const oldest = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.sandboxId, id), eq(orders.status, "to_pack")))
      .orderBy(asc(orders.placedAt), asc(orders.id))
      .limit(8);
    expect(toPack.rows.map((row) => row.id)).toEqual(oldest.map((row) => row.id));
    const placed = toPack.rows.map((row) => row.placedAt.getTime());
    expect(placed).toEqual([...placed].sort((a, b) => a - b));
    for (const row of toPack.rows) {
      expect(row.items.length).toBeGreaterThanOrEqual(1);
      expect(row.items.length).toBeLessThanOrEqual(4);
      expect(row.items.every((item) => item.quantity >= 1 && item.name !== "" && item.colour !== "")).toBe(true);
    }
  });

  it("lists running-low products soonest to sell out", async () => {
    const { low } = await getToday(db, await createSandbox(db, NOW), NOW);

    expect(low.count).toBeGreaterThanOrEqual(5);
    expect(low.count).toBeLessThanOrEqual(7);
    expect(low.soon).toBe(2);
    expect(low.rows).toHaveLength(low.count);
    expect(low.rows.every(isRunningLow)).toBe(true);
    expect(low.rows.filter((row) => sellsOutSoon(row.daysOfCover))).toHaveLength(2);
    const days = low.rows.map((row) => row.daysOfCover ?? Number.POSITIVE_INFINITY);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it("a product with no stock reads as out of stock, not as selling out soon", async () => {
    const id = await createSandbox(db, NOW);
    const before = (await getToday(db, id, NOW)).low;
    expect(before).toMatchObject({ soon: 2, out: 0 });
    const seller = before.rows.find((row) => sellsOutSoon(row.daysOfCover));
    if (!seller) throw new Error("expected a product about to sell out");
    await db.update(products).set({ stock: 0 }).where(and(eq(products.sandboxId, id), eq(products.id, seller.id)));

    const { low } = await getToday(db, id, NOW);
    expect(low).toMatchObject({ count: before.count, soon: 1, out: 1 });
  });

  it("puts sold-out products first and products with no recent sales last", async () => {
    // New products have no sales at all, so their days of stock left are unknown.
    const product = { category: "Desk", colour: "#8a8f96", priceCents: 500, reorderPoint: 5 };
    const a = await createSandbox(db, NOW);
    const b = await createSandbox(db, NOW);
    await db
      .insert(products)
      .values({ ...product, sandboxId: a, id: 41, sku: "TEST-SOLD-OUT", name: "Brass Ruler", variant: "15 cm", stock: 0 });
    await db
      .insert(products)
      .values({ ...product, sandboxId: b, id: 41, sku: "TEST-QUIET", name: "Desk Calendar", variant: "Grey", stock: 2 });

    const soldOut = (await getToday(db, a, NOW)).low.rows;
    expect(soldOut[0]).toMatchObject({ id: 41, stock: 0, daysOfCover: null });
    const quiet = (await getToday(db, b, NOW)).low.rows;
    expect(quiet.at(-1)).toMatchObject({ id: 41, stock: 2, daysOfCover: null });
  });

  it("lists at most 8 running-low products but counts them all", async () => {
    const id = await createSandbox(db, NOW);
    await db.update(products).set({ stock: 0 }).where(eq(products.sandboxId, id));
    const { low } = await getToday(db, id, NOW);
    expect(low.count).toBe(40);
    expect(low.rows).toHaveLength(8);
  });

  it("compares this week's sales with the same span last week", async () => {
    const { sales } = await getToday(db, await createSandbox(db, NOW), NOW);
    expect(sales.thisWeekCents).toBeGreaterThan(0);
    expect(sales.changePct).toBeGreaterThanOrEqual(10);
    expect(sales.changePct).toBeLessThanOrEqual(20);
    expect(sales.days).toHaveLength(7);
  });

  it("uses New York's date late in the evening", async () => {
    const late = new Date("2026-12-11T03:30:00Z");
    expect((await getToday(db, await createSandbox(db, late), late)).today).toBe("2026-12-10");
  });

  it("marks an order packed once, in its own copy only, without moving stock", async () => {
    const a = await createSandbox(db, NOW);
    const b = await createSandbox(db, NOW);
    const before = await getToday(db, a, NOW);
    const row = before.toPack.rows[0];
    const stockBefore = await stockById(db, a);

    expect(await setOrderStatus(db, a, row.id, "packed", NOW)).toEqual({ number: row.number });
    expect(await setOrderStatus(db, a, row.id, "packed", new Date(NOW.getTime() + 60_000))).toEqual({
      number: row.number,
    });

    expect(await countToPack(db, a)).toBe(before.toPack.count - 1);
    const [order] = await db
      .select({ status: orders.status, statusChangedAt: orders.statusChangedAt })
      .from(orders)
      .where(and(eq(orders.sandboxId, a), eq(orders.id, row.id)));
    expect(order).toEqual({ status: "packed", statusChangedAt: NOW });
    expect(await countToPack(db, b)).toBe(before.toPack.count);
    expect(await stockById(db, a)).toEqual(stockBefore);
    expect(await setOrderStatus(db, a, 99_999, "packed", NOW)).toBeNull();
  });

  it("restocks within its own copy only", async () => {
    const a = await createSandbox(db, NOW);
    const b = await createSandbox(db, NOW);
    const product = (await getToday(db, a, NOW)).low.rows[0];

    expect(await restockProduct(db, a, product.id, 10)).toEqual({
      status: "restocked",
      name: product.name,
      variant: product.variant,
      stock: product.stock + 10,
    });
    expect((await stockById(db, b)).get(product.id)).toBe(product.stock);
    expect(await restockProduct(db, a, 99_999, 5)).toBeNull();
  });

  it("a restock can't take stock past 100,000", async () => {
    const id = await createSandbox(db, NOW);
    const product = (await getToday(db, id, NOW)).low.rows[0];
    await db.update(products).set({ stock: 99_990 }).where(and(eq(products.sandboxId, id), eq(products.id, product.id)));

    expect(await restockProduct(db, id, product.id, 11)).toEqual({ status: "full", room: 10 });
    expect((await stockById(db, id)).get(product.id)).toBe(99_990);
    expect(await restockProduct(db, id, product.id, 10)).toEqual({
      status: "restocked",
      name: product.name,
      variant: product.variant,
      stock: 100_000,
    });
  });
});
