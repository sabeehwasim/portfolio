// @vitest-environment node
import { and, eq, inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import { setOrdersStatus } from "@/features/dashboard/mutations";
import { type OrderParams, type OrderSort, parseOrderParams } from "@/features/dashboard/params";
import {
  getOrderByNumber,
  listOrders,
  type OrderExportRow,
  ordersForExport,
  PAGE_SIZE,
} from "@/features/dashboard/queries/orders";
import { createSandbox } from "@/features/dashboard/sandbox";
import { addDays, storeDate } from "@/features/dashboard/time";
import { createTestDb } from "../../helpers/test-db";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const params = (change: Partial<OrderParams> = {}): OrderParams => ({ ...parseOrderParams({}), ...change });
const ascending = (a: number, b: number) => a - b;

function allOrders(db: Db, sandboxId: string) {
  return db.select().from(orders).where(eq(orders.sandboxId, sandboxId));
}

function isSorted(rows: OrderExportRow[], compare: (a: OrderExportRow, b: OrderExportRow) => number): boolean {
  return rows.every((row, i) => i === 0 || compare(rows[i - 1], row) <= 0);
}

describe("the orders list", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  it("pages 25 at a time and clamps a page past the end", async () => {
    const total = (await allOrders(db, copy)).length;
    const first = await listOrders(db, copy, params(), NOW);
    expect(PAGE_SIZE).toBe(25);
    expect(first).toMatchObject({ total, page: 1, pageCount: Math.ceil(total / 25) });
    expect(first.rows).toHaveLength(25);

    const second = await listOrders(db, copy, params({ page: 2 }), NOW);
    const onFirst = new Set(first.rows.map((row) => row.number));
    expect(second.rows).toHaveLength(25);
    expect(second.rows.some((row) => onFirst.has(row.number))).toBe(false);

    const past = await listOrders(db, copy, params({ page: 999 }), NOW);
    expect(past.page).toBe(first.pageCount);
    expect(past.rows).toHaveLength(total - (first.pageCount - 1) * 25);
  });

  it("shows one empty page when nothing matches", async () => {
    expect(await listOrders(db, copy, params({ q: "no such customer", page: 3 }), NOW)).toEqual({
      rows: [],
      total: 0,
      page: 1,
      pageCount: 1,
    });
  });

  it("lists each order's items and counts its units", async () => {
    const { rows } = await listOrders(db, copy, params(), NOW);
    for (const row of rows) {
      expect(row.items.length).toBeGreaterThanOrEqual(1);
      expect(row.itemCount).toBe(row.items.reduce((sum, item) => sum + item.quantity, 0));
    }
  });

  it("filters by several statuses, and by placed date in New York days", async () => {
    const every = await allOrders(db, copy);
    const numbers = (rows: { number: number }[]) => rows.map((row) => row.number).sort(ascending);

    const statuses: OrderParams["statuses"] = ["to_pack", "refunded"];
    const byStatus = await ordersForExport(db, copy, params({ statuses }), NOW);
    expect(numbers(byStatus)).toEqual(numbers(every.filter((order) => statuses.includes(order.status))));
    expect(byStatus.length).toBeGreaterThan(0);

    const today = storeDate(NOW);
    const starts = { today, "7d": addDays(today, -6), "30d": addDays(today, -29) } as const;
    for (const [placed, from] of Object.entries(starts) as [keyof typeof starts, string][]) {
      const rows = await ordersForExport(db, copy, params({ placed }), NOW);
      expect(numbers(rows)).toEqual(numbers(every.filter((order) => storeDate(order.placedAt) >= from)));
      expect(rows.length).toBeGreaterThan(0);
    }
    expect(await ordersForExport(db, copy, params({ placed: "all" }), NOW)).toHaveLength(every.length);
  });

  it("finds orders by number, customer, product and SKU", async () => {
    const every = await allOrders(db, copy);
    const items = await db
      .select({ orderId: orderItems.orderId, name: products.name, variant: products.variant, sku: products.sku })
      .from(orderItems)
      .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
      .where(eq(orderItems.sandboxId, copy));
    const expected = (q: string) => {
      const text = q.toLowerCase();
      const number = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
      return every
        .filter(
          (order) =>
            order.number === number ||
            order.customerName.toLowerCase().includes(text) ||
            items.some(
              (item) =>
                item.orderId === order.id &&
                [item.name, item.variant, item.sku].some((value) => value.toLowerCase().includes(text)),
            ),
        )
        .map((order) => order.number)
        .sort(ascending);
    };
    const found = async (q: string) =>
      (await ordersForExport(db, copy, params({ q }), NOW)).map((row) => row.number).sort(ascending);

    const order = every[17];
    expect(await found(`#${order.number}`)).toEqual([order.number]);
    expect(await found(String(order.number))).toEqual([order.number]);

    const customer = order.customerName.split(" ")[0].toUpperCase();
    expect(await found(customer)).toEqual(expected(customer));
    expect(await found(customer)).toContain(order.number);

    expect(await found("planner")).toEqual(expected("planner"));
    expect((await found("planner")).length).toBeGreaterThan(0);

    const sku = items.find((item) => item.orderId === order.id)?.sku.toLowerCase() ?? "";
    expect(await found(sku)).toEqual(expected(sku));
    expect(await found(sku)).toContain(order.number);
  });

  it("matches % and _ literally", async () => {
    expect((await listOrders(db, copy, params({ q: "%" }), NOW)).total).toBe(0);
    expect((await listOrders(db, copy, params({ q: "_" }), NOW)).total).toBe(0);

    const [order] = await allOrders(db, copy);
    await db
      .update(orders)
      .set({ customerName: "Ada 100%_Lovelace\\" })
      .where(and(eq(orders.sandboxId, copy), eq(orders.id, order.id)));
    for (const q of ["%", "_", "0%_L", "\\"]) {
      expect((await ordersForExport(db, copy, params({ q }), NOW)).map((row) => row.number)).toEqual([order.number]);
    }
  });

  it("sorts by newest, oldest, total and ship-by", async () => {
    const sorted = (sort: OrderSort) => ordersForExport(db, copy, params({ sort }), NOW);
    const time = (row: OrderExportRow) => row.placedAt.getTime();

    expect(isSorted(await sorted("newest"), (a, b) => time(b) - time(a))).toBe(true);
    expect(isSorted(await sorted("oldest"), (a, b) => time(a) - time(b))).toBe(true);
    const byTotal = await sorted("total");
    expect(isSorted(byTotal, (a, b) => b.totalCents - a.totalCents)).toBe(true);
    expect(
      isSorted(await sorted("ship-by"), (a, b) => a.shipBy.localeCompare(b.shipBy) || time(a) - time(b)),
    ).toBe(true);

    const firstPage = await listOrders(db, copy, params({ sort: "total" }), NOW);
    expect(firstPage.rows.map((row) => row.number)).toEqual(byTotal.slice(0, 25).map((row) => row.number));
  });

  it("changes many orders at once, in its own copy only", async () => {
    const other = await createSandbox(db, NOW);
    const ids = (await allOrders(db, copy))
      .filter((order) => order.status === "to_pack")
      .slice(0, 3)
      .map((order) => order.id);
    const later = new Date(NOW.getTime() + 60_000);
    const changed = (sandboxId: string) =>
      db
        .select({ status: orders.status, statusChangedAt: orders.statusChangedAt })
        .from(orders)
        .where(and(eq(orders.sandboxId, sandboxId), inArray(orders.id, ids)));

    expect(ids).toHaveLength(3);
    expect(await setOrdersStatus(db, copy, [...ids, 99_999], "shipped", later)).toBe(3);
    expect(await changed(copy)).toEqual(ids.map(() => ({ status: "shipped", statusChangedAt: later })));
    expect((await changed(other)).some((order) => order.statusChangedAt.getTime() === later.getTime())).toBe(false);

    // Orders already shipped count as found, and keep the time they changed.
    expect(await setOrdersStatus(db, copy, ids, "shipped", new Date(later.getTime() + 60_000))).toBe(3);
    expect(await changed(copy)).toEqual(ids.map(() => ({ status: "shipped", statusChangedAt: later })));
    expect(await setOrdersStatus(db, copy, [99_999], "packed", later)).toBe(0);
  });
});

describe("one order", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  it("returns an order's lines, adding up to its total, from its own copy only", async () => {
    const other = await createSandbox(db, NOW);
    const [order] = await allOrders(db, copy).orderBy(orders.id).limit(1);
    const later = new Date(NOW.getTime() + 60_000);
    await db
      .update(orders)
      .set({ status: "refunded", statusChangedAt: later, customerName: "Someone Else" })
      .where(and(eq(orders.sandboxId, other), eq(orders.number, order.number)));

    const detail = await getOrderByNumber(db, copy, order.number);
    expect(detail).toMatchObject({
      id: order.id,
      number: order.number,
      customerName: order.customerName,
      shipCity: order.shipCity,
      status: order.status,
      placedAt: order.placedAt,
      shipBy: order.shipBy,
      statusChangedAt: order.statusChangedAt,
      totalCents: order.totalCents,
    });
    const lines = detail?.lines ?? [];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.lineCents).toBe(line.quantity * line.unitPriceCents);
      expect(line).toEqual(expect.objectContaining({ name: expect.any(String), sku: expect.any(String), colour: expect.any(String) }));
    }
    expect(lines.reduce((sum, line) => sum + line.lineCents, 0)).toBe(order.totalCents);
    expect(lines.map((line) => line.productId)).toEqual([...lines.map((line) => line.productId)].sort(ascending));
  });

  it("returns null for a number not in the copy", async () => {
    expect(await getOrderByNumber(db, copy, 99_999)).toBeNull();
    expect(await getOrderByNumber(db, "00000000-0000-4000-8000-000000000000", 10_001)).toBeNull();
  });
});

