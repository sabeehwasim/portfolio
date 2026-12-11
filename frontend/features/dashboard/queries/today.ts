import { and, asc, count, eq, gt, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import { daysOfCover, SALES_WINDOW_MS, sellsOutSoon, type WeekSales, weekSales } from "../metrics";
import { addDays, startOfStoreDay, storeDate, weekStart } from "../time";

export type ItemChip = { productId: number; name: string; variant: string; colour: string; quantity: number };
export type ToPackRow = {
  id: number;
  number: number;
  customerName: string;
  placedAt: Date;
  shipBy: string;
  items: ItemChip[];
};
export type LowRow = {
  id: number;
  name: string;
  variant: string;
  sku: string;
  colour: string;
  stock: number;
  reorderPoint: number;
  daysOfCover: number | null;
};
export type TodayData = {
  today: string;
  toPack: { count: number; overdue: number; dueToday: number; rows: ToPackRow[] };
  low: { count: number; soon: number; rows: LowRow[] };
  sales: WeekSales;
};

/** Today lists at most this many orders to pack, and as many running-low products. The counts cover all. */
const LIST_LIMIT = 8;

/** Everything Today shows, for one copy, as of `now` in the store's time zone. */
export async function getToday(db: Db, sandboxId: string, now: Date): Promise<TodayData> {
  const today = storeDate(now);
  const [toPack, low, sales] = await Promise.all([
    packingQueue(db, sandboxId, today),
    runningLow(db, sandboxId, now),
    salesThisWeek(db, sandboxId, today, now),
  ]);
  return { today, toPack, low, sales };
}

export async function countToPack(db: Db, sandboxId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(orders)
    .where(and(eq(orders.sandboxId, sandboxId), eq(orders.status, "to_pack")));
  return row.count;
}

/** Units of each product in orders placed after `since` that weren't refunded. */
export async function unitsSoldByProduct(db: Db, sandboxId: string, since: Date): Promise<Map<number, number>> {
  const rows = await db
    .select({ productId: orderItems.productId, units: sql<number>`sum(${orderItems.quantity})`.mapWith(Number) })
    .from(orderItems)
    .innerJoin(orders, and(eq(orders.sandboxId, orderItems.sandboxId), eq(orders.id, orderItems.orderId)))
    .where(and(eq(orderItems.sandboxId, sandboxId), gt(orders.placedAt, since), ne(orders.status, "refunded")))
    .groupBy(orderItems.productId);
  return new Map(rows.map((row) => [row.productId, row.units]));
}

async function packingQueue(db: Db, sandboxId: string, today: string): Promise<TodayData["toPack"]> {
  const waiting = and(eq(orders.sandboxId, sandboxId), eq(orders.status, "to_pack"));
  const [[totals], rows] = await Promise.all([
    db
      .select({
        count: count(),
        overdue: sql<number>`count(*) filter (where ${orders.shipBy} < ${today})`.mapWith(Number),
        dueToday: sql<number>`count(*) filter (where ${orders.shipBy} = ${today})`.mapWith(Number),
      })
      .from(orders)
      .where(waiting),
    db
      .select({
        id: orders.id,
        number: orders.number,
        customerName: orders.customerName,
        placedAt: orders.placedAt,
        shipBy: orders.shipBy,
      })
      .from(orders)
      .where(waiting)
      .orderBy(asc(orders.placedAt), asc(orders.id))
      .limit(LIST_LIMIT),
  ]);
  const chips = await itemChips(
    db,
    sandboxId,
    rows.map((row) => row.id),
  );
  return { ...totals, rows: rows.map((row) => ({ ...row, items: chips.get(row.id) ?? [] })) };
}

async function itemChips(db: Db, sandboxId: string, orderIds: number[]): Promise<Map<number, ItemChip[]>> {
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

async function runningLow(db: Db, sandboxId: string, now: Date): Promise<TodayData["low"]> {
  const [rows, sold] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        variant: products.variant,
        sku: products.sku,
        colour: products.colour,
        stock: products.stock,
        reorderPoint: products.reorderPoint,
      })
      .from(products)
      .where(and(eq(products.sandboxId, sandboxId), lte(products.stock, products.reorderPoint))),
    unitsSoldByProduct(db, sandboxId, new Date(now.getTime() - SALES_WINDOW_MS)),
  ]);
  const low = rows
    .map((row) => ({ ...row, daysOfCover: daysOfCover(row.stock, sold.get(row.id) ?? 0) }))
    .sort(soonestToSellOut);
  return {
    count: low.length,
    soon: low.filter((row) => sellsOutSoon(row.daysOfCover)).length,
    rows: low.slice(0, LIST_LIMIT),
  };
}

/** Sold out first, then the fewest days of stock left, then products with no recent sales to judge a pace by. */
function soonestToSellOut(a: LowRow, b: LowRow): number {
  const group = (row: LowRow) => (row.stock <= 0 ? 0 : row.daysOfCover === null ? 2 : 1);
  return group(a) - group(b) || (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0) || a.id - b.id;
}

/** Orders from last Monday on: this week so far, and all of last week for the grey bars. */
async function salesThisWeek(db: Db, sandboxId: string, today: string, now: Date): Promise<WeekSales> {
  const from = startOfStoreDay(addDays(weekStart(today), -7));
  const rows = await db
    .select({ placedAt: orders.placedAt, totalCents: orders.totalCents, status: orders.status })
    .from(orders)
    .where(and(eq(orders.sandboxId, sandboxId), gte(orders.placedAt, from), lte(orders.placedAt, now)));
  return weekSales(rows, now);
}
