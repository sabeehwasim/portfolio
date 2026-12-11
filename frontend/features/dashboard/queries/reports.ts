import { and, eq, gte, lte } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import { periodReport, type ReportData, type ReportOrder } from "../metrics";
import { addDays, startOfStoreDay, storeDate } from "../time";

/**
 * One copy's report on the last `days` days as of `now`. Reads the orders placed since the period before began,
 * with their lines, and the copy's products to name the best sellers.
 */
export async function getReport(db: Db, sandboxId: string, now: Date, days: 7 | 30): Promise<ReportData> {
  const from = startOfStoreDay(addDays(storeDate(now), 1 - 2 * days));
  const placed = and(eq(orders.sandboxId, sandboxId), gte(orders.placedAt, from), lte(orders.placedAt, now));
  const [orderRows, lineRows, productRows] = await Promise.all([
    db
      .select({ id: orders.id, placedAt: orders.placedAt, totalCents: orders.totalCents, status: orders.status })
      .from(orders)
      .where(placed),
    db
      .select({
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        quantity: orderItems.quantity,
        unitPriceCents: orderItems.unitPriceCents,
      })
      .from(orderItems)
      .innerJoin(orders, and(eq(orders.sandboxId, orderItems.sandboxId), eq(orders.id, orderItems.orderId)))
      .where(and(eq(orderItems.sandboxId, sandboxId), placed)),
    db
      .select({ id: products.id, name: products.name, variant: products.variant, colour: products.colour })
      .from(products)
      .where(eq(products.sandboxId, sandboxId)),
  ]);

  const linesByOrder = new Map<number, ReportOrder["lines"]>();
  for (const { orderId, ...line } of lineRows) {
    const lines = linesByOrder.get(orderId);
    if (lines) lines.push(line);
    else linesByOrder.set(orderId, [line]);
  }
  const reportOrders = orderRows.map(({ id, ...order }) => ({ ...order, lines: linesByOrder.get(id) ?? [] }));
  return periodReport(reportOrders, productRows, now, days);
}
