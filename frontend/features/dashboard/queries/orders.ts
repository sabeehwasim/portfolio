import { and, asc, count, desc, eq, exists, gte, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import type { OrderStatus } from "@/db/schema/dashboard";
import { MAX_ID } from "../inputs";
import type { OrderParams, OrderSort, PlacedFilter } from "../params";
import { addDays, startOfStoreDay, storeDate } from "../time";
import { type ItemChip, itemChips } from "./items";

/** The orders page shows this many orders at a time. */
export const PAGE_SIZE = 25;

export type OrderRow = {
  id: number;
  number: number;
  placedAt: Date;
  customerName: string;
  items: ItemChip[];
  /** Units across all the order's lines. */
  itemCount: number;
  totalCents: number;
  status: OrderStatus;
  shipBy: string;
};

export type OrderList = { rows: OrderRow[]; total: number; page: number; pageCount: number };

export type OrderExportRow = {
  number: number;
  placedAt: Date;
  customerName: string;
  shipCity: string;
  itemCount: number;
  totalCents: number;
  status: OrderStatus;
  shipBy: string;
};

/** How many days before today each placed filter reaches back, counting today as the first day. */
const PLACED_DAYS_BACK: Record<Exclude<PlacedFilter, "all">, number> = { today: 0, "7d": 6, "30d": 29 };

/** Every sort ends on the id, so orders with equal values keep one order from page to page. */
const ORDERINGS: Record<OrderSort, SQL[]> = {
  newest: [desc(orders.placedAt), desc(orders.id)],
  oldest: [asc(orders.placedAt), asc(orders.id)],
  total: [desc(orders.totalCents), desc(orders.placedAt), desc(orders.id)],
  "ship-by": [asc(orders.shipBy), asc(orders.placedAt), asc(orders.id)],
};

/** One page of the orders that match, with each order's items. A page past the end shows the last page. */
export async function listOrders(db: Db, sandboxId: string, params: OrderParams, now: Date): Promise<OrderList> {
  const where = matching(db, sandboxId, params, now);
  const pageOf = (page: number) =>
    db
      .select({
        id: orders.id,
        number: orders.number,
        placedAt: orders.placedAt,
        customerName: orders.customerName,
        totalCents: orders.totalCents,
        status: orders.status,
        shipBy: orders.shipBy,
      })
      .from(orders)
      .where(where)
      .orderBy(...ORDERINGS[params.sort])
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE);

  // The count and the asked-for page go together; only a page past the end costs a second trip.
  const [[{ total }], asked] = await Promise.all([db.select({ total: count() }).from(orders).where(where), pageOf(params.page)]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(params.page, pageCount);
  const rows = page === params.page ? asked : await pageOf(page);

  const chips = await itemChips(
    db,
    sandboxId,
    rows.map((row) => row.id),
  );
  return {
    rows: rows.map((row) => {
      const items = chips.get(row.id) ?? [];
      return { ...row, items, itemCount: items.reduce((sum, item) => sum + item.quantity, 0) };
    }),
    total,
    page,
    pageCount,
  };
}

/** Every order that matches, in the list's order, with what the CSV export needs. */
export async function ordersForExport(
  db: Db,
  sandboxId: string,
  params: OrderParams,
  now: Date,
): Promise<OrderExportRow[]> {
  const units = db
    .select({ units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)` })
    .from(orderItems)
    .where(and(eq(orderItems.sandboxId, orders.sandboxId), eq(orderItems.orderId, orders.id)));
  return db
    .select({
      number: orders.number,
      placedAt: orders.placedAt,
      customerName: orders.customerName,
      shipCity: orders.shipCity,
      itemCount: sql<number>`(${units})`.mapWith(Number),
      totalCents: orders.totalCents,
      status: orders.status,
      shipBy: orders.shipBy,
    })
    .from(orders)
    .where(matching(db, sandboxId, params, now))
    .orderBy(...ORDERINGS[params.sort]);
}

/** The orders in one copy that pass the status, placed and search filters. */
function matching(db: Db, sandboxId: string, params: OrderParams, now: Date): SQL | undefined {
  const filters: (SQL | undefined)[] = [eq(orders.sandboxId, sandboxId)];
  if (params.statuses.length > 0) filters.push(inArray(orders.status, params.statuses));
  if (params.placed !== "all") {
    const from = addDays(storeDate(now), -PLACED_DAYS_BACK[params.placed]);
    filters.push(gte(orders.placedAt, startOfStoreDay(from)));
  }
  if (params.q) filters.push(search(db, params.q));
  return and(...filters);
}

/**
 * Orders whose number is the search (digits, with or without "#"), or whose customer, or one of whose products'
 * name, variant or SKU, contains it. Case is ignored, and %, _ and \ match themselves.
 */
function search(db: Db, q: string): SQL | undefined {
  const pattern = `%${q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  const number = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
  const inItems = db
    .select({ one: sql`1` })
    .from(orderItems)
    .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
    .where(
      and(
        eq(orderItems.sandboxId, orders.sandboxId),
        eq(orderItems.orderId, orders.id),
        or(ilike(products.name, pattern), ilike(products.variant, pattern), ilike(products.sku, pattern)),
      ),
    );
  return or(
    number !== null && number <= MAX_ID ? eq(orders.number, number) : undefined,
    ilike(orders.customerName, pattern),
    exists(inItems),
  );
}
