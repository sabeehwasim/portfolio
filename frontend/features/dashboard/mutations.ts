import { and, count, eq, inArray, lte, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orders, products } from "@/db/schema";
import type { OrderStatus } from "@/db/schema/dashboard";
import { changeCount, type FieldChange, type ImportPreview } from "./csv/import";
import { MAX_STOCK } from "./metrics";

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

export type RestockResult =
  | { status: "restocked"; name: string; variant: string; stock: number }
  | { status: "full"; room: number };

/**
 * Adds units to one product's stock in one copy, as long as stock stays within the 100,000 that edits and imports
 * allow; otherwise nothing changes and the result says how many units still fit. Null when the copy has no such
 * product.
 */
export async function restockProduct(
  db: Db,
  sandboxId: string,
  productId: number,
  units: number,
): Promise<RestockResult | null> {
  const product = and(eq(products.sandboxId, sandboxId), eq(products.id, productId));
  const [restocked] = await db
    .update(products)
    .set({ stock: sql`${products.stock} + ${units}` })
    .where(and(product, lte(products.stock, MAX_STOCK - units)))
    .returning({ name: products.name, variant: products.variant, stock: products.stock });
  if (restocked) return { status: "restocked", ...restocked };
  const [current] = await db.select({ stock: products.stock }).from(products).where(product);
  return current ? { status: "full", room: Math.max(0, MAX_STOCK - current.stock) } : null;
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

/**
 * Applies an import's preview to one copy in a single statement, so it applies all or nothing: the changes update
 * their products, and new products are numbered on from the copy's highest id. Returns how many products changed
 * or were added. Fails, changing nothing, if a new SKU or id is already taken, as when another tab got there first.
 */
export async function applyImport(db: Db, sandboxId: string, preview: ImportPreview): Promise<number> {
  if (changeCount(preview) === 0) return 0;
  const after = (fields: FieldChange[], field: FieldChange["field"]) => fields.find((f) => f.field === field)?.after ?? null;

  // Untyped parameters in VALUES would be text, so each one is cast.
  const changed =
    preview.changes.length === 0
      ? sql`select 1 where false`
      : sql`update ${products} as p
          set stock = coalesce(v.stock, p.stock),
              reorder_point = coalesce(v.reorder_point, p.reorder_point),
              price_cents = coalesce(v.price_cents, p.price_cents)
          from (values ${sql.join(
            preview.changes.map(
              (change) =>
                sql`(${change.productId}::int, ${after(change.fields, "stock")}::int, ${after(change.fields, "reorderPoint")}::int, ${after(change.fields, "priceCents")}::int)`,
            ),
            sql`, `,
          )}) as v(id, stock, reorder_point, price_cents)
          where p.sandbox_id = ${sandboxId}::uuid and p.id = v.id
          returning 1`;
  const added =
    preview.newProducts.length === 0
      ? sql`select 1 where false`
      : sql`insert into ${products} (sandbox_id, id, sku, name, variant, category, colour, price_cents, stock, reorder_point)
          select ${sandboxId}::uuid, top.id + n.position, n.sku, n.name, n.variant, n.category, n.colour, n.price_cents, n.stock, n.reorder_point
          from (select coalesce(max(id), 0) as id from ${products} where sandbox_id = ${sandboxId}::uuid) as top,
            (values ${sql.join(
              preview.newProducts.map(
                (product, index) =>
                  sql`(${index + 1}::int, ${product.sku}::text, ${product.name}::text, ${product.variant}::text, ${product.category}::text, ${product.colour}::text, ${product.priceCents}::int, ${product.stock}::int, ${product.reorderPoint}::int)`,
              ),
              sql`, `,
            )}) as n(position, sku, name, variant, category, colour, price_cents, stock, reorder_point)
          returning 1`;

  const result = (await db.execute(
    sql`with changed as (${changed}), added as (${added})
      select ((select count(*) from changed) + (select count(*) from added))::int as applied`,
  )) as unknown as { rows: { applied: number | string }[] };
  return Number(result.rows[0]?.applied ?? 0);
}

/** True for Postgres's unique-violation error, wherever the driver or Drizzle has wrapped it. */
export function isUniqueViolation(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
