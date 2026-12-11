// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { orderItems, orders, products, sandboxes } from "@/db/schema";
import { createTestDb } from "../../helpers/test-db";

const PLACED = new Date("2026-12-10T15:00:00Z");

async function newSandbox(db: Db): Promise<string> {
  const [row] = await db.insert(sandboxes).values({}).returning({ id: sandboxes.id });
  return row.id;
}

function product(sandboxId: string, id: number, sku: string) {
  return { sandboxId, id, sku, name: "Gel pen", variant: "Black", category: "Pens", colour: "#1F2933", priceCents: 300, stock: 10, reorderPoint: 6 };
}

function order(sandboxId: string, id: number, number: number) {
  return {
    sandboxId, id, number, customerName: "Ada Park", shipCity: "Portland, OR", status: "to_pack" as const,
    placedAt: PLACED, shipBy: "2026-12-12", statusChangedAt: PLACED, totalCents: 600,
  };
}

describe("dashboard schema", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  it("deletes a copy's products, orders and items with its sandbox", async () => {
    const a = await newSandbox(db);
    await db.insert(products).values(product(a, 1, "PEN-GEL-BLK"));
    await db.insert(orders).values(order(a, 1, 10001));
    await db.insert(orderItems).values({ sandboxId: a, orderId: 1, productId: 1, quantity: 2, unitPriceCents: 300 });

    await db.delete(sandboxes).where(eq(sandboxes.id, a));

    expect(await db.select().from(products)).toEqual([]);
    expect(await db.select().from(orders)).toEqual([]);
    expect(await db.select().from(orderItems)).toEqual([]);
  });

  it("refuses an item that points at another copy's order", async () => {
    const a = await newSandbox(db);
    const b = await newSandbox(db);
    await db.insert(orders).values(order(a, 1, 10001));
    await db.insert(products).values(product(b, 1, "PEN-GEL-BLK"));

    await expect(
      db.insert(orderItems).values({ sandboxId: b, orderId: 1, productId: 1, quantity: 1, unitPriceCents: 300 }),
    ).rejects.toThrow();
  });

  it("allows the same SKU and order number in two copies, not twice in one", async () => {
    const a = await newSandbox(db);
    const b = await newSandbox(db);
    await db.insert(products).values([product(a, 1, "PEN-GEL-BLK"), product(b, 1, "PEN-GEL-BLK")]);
    await db.insert(orders).values([order(a, 1, 10001), order(b, 1, 10001)]);

    await expect(db.insert(products).values(product(a, 2, "PEN-GEL-BLK"))).rejects.toThrow();
    await expect(db.insert(orders).values(order(a, 2, 10001))).rejects.toThrow();
  });

  it("starts a new copy unfinished, with its creation time set", async () => {
    const [row] = await db.insert(sandboxes).values({}).returning();
    expect(row.readyAt).toBeNull();
    expect(row.createdAt).toBeInstanceOf(Date);
  });
});
