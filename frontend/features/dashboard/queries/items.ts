import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, products } from "@/db/schema";

/** One line of an order as a list shows it: the product's colour and name, and how many. */
export type ItemChip = { productId: number; name: string; variant: string; colour: string; quantity: number };

/** The items of each of `orderIds` in one copy, by order, each order's lines in product order. */
export async function itemChips(db: Db, sandboxId: string, orderIds: number[]): Promise<Map<number, ItemChip[]>> {
  const chips = new Map<number, ItemChip[]>();
  if (orderIds.length === 0) return chips;
  const rows = await db
    .select({
      orderId: orderItems.orderId,
      productId: orderItems.productId,
      name: products.name,
      variant: products.variant,
      colour: products.colour,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
    .where(and(eq(orderItems.sandboxId, sandboxId), inArray(orderItems.orderId, orderIds)))
    .orderBy(asc(orderItems.orderId), asc(orderItems.productId));
  for (const { orderId, ...chip } of rows) {
    const list = chips.get(orderId) ?? [];
    list.push(chip);
    chips.set(orderId, list);
  }
  return chips;
}
