import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orders, products } from "@/db/schema";
import type { OrderStatus } from "@/db/schema/dashboard";

/**
 * Sets one order's status in one copy and returns its number, or null when the copy has no such order.
 * Setting the status it already has changes nothing, so the time of the last change stays put. A status
 * never moves stock: stock changes only by restocking or editing it.
 */
export async function setOrderStatus(
  db: Db,
  sandboxId: string,
  orderId: number,
  status: OrderStatus,
  now: Date,
): Promise<{ number: number } | null> {
  const thisOrder = and(eq(orders.sandboxId, sandboxId), eq(orders.id, orderId));
  const [changed] = await db
    .update(orders)
    .set({ status, statusChangedAt: now })
    .where(and(thisOrder, ne(orders.status, status)))
    .returning({ number: orders.number });
  if (changed) return changed;
  const [unchanged] = await db.select({ number: orders.number }).from(orders).where(thisOrder);
  return unchanged ?? null;
}

/**
 * Sets the status of several orders in one copy and returns how many of them the copy has. Orders that already
 * have the status count as found and keep the time of their last change, as with one order.
 */
export async function setOrdersStatus(
  db: Db,
  sandboxId: string,
  orderIds: number[],
  status: OrderStatus,
  now: Date,
): Promise<number> {
  if (orderIds.length === 0) return 0;
  const these = and(eq(orders.sandboxId, sandboxId), inArray(orders.id, [...new Set(orderIds)]));
  // The change touches only statuses, so counting the orders found doesn't have to wait for it.
  const [[{ found }]] = await Promise.all([
    db.select({ found: count() }).from(orders).where(these),
    db
      .update(orders)
      .set({ status, statusChangedAt: now })
      .where(and(these, ne(orders.status, status))),
  ]);
  return found;
}

/** Adds units to one product's stock in one copy. Null when the copy has no such product. */
export async function restockProduct(
  db: Db,
  sandboxId: string,
  productId: number,
  units: number,
): Promise<{ name: string; variant: string; stock: number } | null> {
  const [product] = await db
    .update(products)
    .set({ stock: sql`${products.stock} + ${units}` })
    .where(and(eq(products.sandboxId, sandboxId), eq(products.id, productId)))
    .returning({ name: products.name, variant: products.variant, stock: products.stock });
  return product ?? null;
}

/** Sets one product's stock or reorder point in one copy. Null when the copy has no such product. */
export async function updateProductNumber(
  db: Db,
  sandboxId: string,
  productId: number,
  field: "stock" | "reorderPoint",
  value: number,
): Promise<{ name: string; variant: string } | null> {
  const [product] = await db
    .update(products)
    .set(field === "stock" ? { stock: value } : { reorderPoint: value })
    .where(and(eq(products.sandboxId, sandboxId), eq(products.id, productId)))
    .returning({ name: products.name, variant: products.variant });
  return product ?? null;
}
