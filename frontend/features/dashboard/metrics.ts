import { ORDER_STATUSES, type OrderStatus } from "@/db/schema/order-statuses";
import { addDays, sameTimeDaysAgo, startOfStoreDay, storeDate, weekStart } from "./time";

/**
 * "Units sold in the last 14 days" always means orders that weren't refunded, placed after now minus this,
 * in the generator, Today and Inventory alike.
 */
export const SALES_WINDOW_MS = 14 * 86_400_000;

type StockLevel = { stock: number; reorderPoint: number };

/** The most stock a product can hold, as edits and imports allow. */
export const MAX_STOCK = 100_000;

/** The most units one restock adds. */
export const MAX_RESTOCK = 10_000;

/** Days of stock left at the last 14 days' pace, or null when nothing sold and there is no pace. */
export function daysOfCover(stock: number, unitsSold14: number): number | null {
  return unitsSold14 === 0 ? null : (stock * 14) / unitsSold14;
}

/** Running low means stock at or below the reorder point, out of stock included. */
export function isRunningLow({ stock, reorderPoint }: StockLevel): boolean {
  return stock <= reorderPoint;
}

export function stockState(level: StockLevel): "ok" | "low" | "out" {
  if (level.stock <= 0) return "out";
  return isRunningLow(level) ? "low" : "ok";
}

export function sellsOutSoon(days: number | null): boolean {
  return days !== null && days <= 3;
}

type Cover = { id: number; stock: number; daysOfCover: number | null };

/** Sold out first, then the fewest days of stock left, then products with no recent sales to judge a pace by. */
export function soonestToSellOut(a: Cover, b: Cover): number {
  const group = (row: Cover) => (row.stock <= 0 ? 0 : row.daysOfCover === null ? 2 : 1);
  return group(a) - group(b) || (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0) || a.id - b.id;
}

/**
 * Restock's default: enough to reach twice the reorder point, but no more than one restock adds or than stock can
 * still take, and at least 1 unit.
 */
export function restockDefault({ stock, reorderPoint }: StockLevel): number {
  return Math.max(1, Math.min(2 * reorderPoint - stock, MAX_RESTOCK, MAX_STOCK - stock));
}

/** The change as a whole percent, or null when there was nothing before to compare with. */
export function percentChange(current: number, previous: number): number | null {
  return previous === 0 ? null : Math.round(((current - previous) * 100) / previous);
}

export type SaleOrder = { placedAt: Date; totalCents: number; status: OrderStatus };

/** Takings from orders placed from `from` to `to`, both included. Refunded orders never count as sales. */
export function salesCents(orders: SaleOrder[], from: Date, to: Date): number {
  let cents = 0;
  for (const order of orders) {
    const placed = order.placedAt.getTime();
    if (order.status !== "refunded" && placed >= from.getTime() && placed <= to.getTime()) {
      cents += order.totalCents;
    }
  }
  return cents;
}

export type WeekSales = {
  thisWeekCents: number;
  lastWeekCents: number;
  changePct: number | null;
  days: { date: string; cents: number | null; ghostCents: number }[];
};

/**
 * This week (Monday 00:00 to now) against the same span of last week, with a bar for each day from Monday
 * to Sunday: `cents` is null for days still to come, and `ghostCents` is the whole of that day last week.
 */
export function weekSales(orders: SaleOrder[], now: Date): WeekSales {
  const today = storeDate(now);
  const monday = weekStart(today);
  const lastWeekStart = startOfStoreDay(addDays(monday, -7));
  const thisWeekCents = salesCents(orders, startOfStoreDay(monday), now);
  const lastWeekCents = salesCents(orders, lastWeekStart, sameTimeDaysAgo(now, 7));
  const centsByDay = salesByDay(orders, lastWeekStart, now);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      cents: date > today ? null : (centsByDay.get(date) ?? 0),
      ghostCents: centsByDay.get(addDays(date, -7)) ?? 0,
    };
  });

  return { thisWeekCents, lastWeekCents, changePct: percentChange(thisWeekCents, lastWeekCents), days };
}

/** Takings per store day (`YYYY-MM-DD`) from orders placed from `from` to `to`, both included, refunds left out. */
function salesByDay(orders: SaleOrder[], from: Date, to: Date): Map<string, number> {
  const centsByDay = new Map<string, number>();
  for (const order of orders) {
    const placed = order.placedAt.getTime();
    if (order.status === "refunded" || placed < from.getTime() || placed > to.getTime()) continue;
    const day = storeDate(order.placedAt);
    centsByDay.set(day, (centsByDay.get(day) ?? 0) + order.totalCents);
  }
  return centsByDay;
}

export type ReportOrder = SaleOrder & { lines: { productId: number; quantity: number; unitPriceCents: number }[] };
export type ReportProduct = { id: number; name: string; variant: string; colour: string };

/** A headline figure for the period, the same figure for the period before it, and the change between them. */
export type Tile = { current: number; previous: number; changePct: number | null };

export type ReportData = {
  days: 7 | 30;
  revenue: Tile;
  orders: Tile;
  averageOrder: Tile;
  byDay: { date: string; cents: number; ghostCents: number }[];
  topProducts: { productId: number; name: string; variant: string; colour: string; cents: number }[];
  byStatus: { status: OrderStatus; count: number }[];
};

/** Reports rank at most this many products. */
const TOP_PRODUCTS = 5;

/**
 * The last `days` store days up to now, against the same span just before them, which ends at the same time of
 * day `days` days ago. Revenue and order counts leave out refunds. Each day's bar sits beside the whole of the
 * day one period earlier, in grey. The top products rank this period's sales by product, and the status counts
 * cover every order placed in the period, refunds included.
 */
export function periodReport(orders: ReportOrder[], products: ReportProduct[], now: Date, days: 7 | 30): ReportData {
  const first = addDays(storeDate(now), 1 - days);
  const currentFrom = startOfStoreDay(first);
  const previousFrom = startOfStoreDay(addDays(first, -days));
  const previousTo = sameTimeDaysAgo(now, days);
  const current = orders.filter((order) => isPlaced(order, currentFrom, now));
  const currentSales = current.filter((order) => order.status !== "refunded");
  const previousSales = orders.filter((order) => order.status !== "refunded" && isPlaced(order, previousFrom, previousTo));

  const revenue = tile(totalOf(currentSales), totalOf(previousSales));
  const centsByDay = salesByDay(orders, previousFrom, now);
  return {
    days,
    revenue,
    orders: tile(currentSales.length, previousSales.length),
    averageOrder: tile(average(revenue.current, currentSales.length), average(revenue.previous, previousSales.length)),
    byDay: Array.from({ length: days }, (_, i) => {
      const date = addDays(first, i);
      return { date, cents: centsByDay.get(date) ?? 0, ghostCents: centsByDay.get(addDays(date, -days)) ?? 0 };
    }),
    topProducts: topProducts(currentSales, products),
    byStatus: ORDER_STATUSES.map((status) => ({
      status,
      count: current.filter((order) => order.status === status).length,
    })),
  };
}

function isPlaced(order: SaleOrder, from: Date, to: Date): boolean {
  return order.placedAt.getTime() >= from.getTime() && order.placedAt.getTime() <= to.getTime();
}

function totalOf(orders: SaleOrder[]): number {
  return orders.reduce((cents, order) => cents + order.totalCents, 0);
}

function tile(current: number, previous: number): Tile {
  return { current, previous, changePct: percentChange(current, previous) };
}

/** Average order value in whole cents, or 0 when there were no orders. */
function average(cents: number, count: number): number {
  return count === 0 ? 0 : Math.round(cents / count);
}

/** The products that took the most, biggest first; a tie goes to the lower id, so the order never wobbles. */
function topProducts(sales: ReportOrder[], products: ReportProduct[]): ReportData["topProducts"] {
  const centsById = new Map<number, number>();
  for (const order of sales) {
    for (const line of order.lines) {
      centsById.set(line.productId, (centsById.get(line.productId) ?? 0) + line.quantity * line.unitPriceCents);
    }
  }
  const byId = new Map(products.map((product) => [product.id, product]));
  return [...centsById]
    .sort(([idA, centsA], [idB, centsB]) => centsB - centsA || idA - idB)
    .flatMap(([productId, cents]) => {
      const product = byId.get(productId);
      return product ? [{ productId, name: product.name, variant: product.variant, colour: product.colour, cents }] : [];
    })
    .slice(0, TOP_PRODUCTS);
}
