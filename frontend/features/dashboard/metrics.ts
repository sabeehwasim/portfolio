import type { OrderStatus } from "@/db/schema/dashboard";
import { addDays, sameTimeDaysAgo, startOfStoreDay, storeDate, weekStart } from "./time";

/**
 * "Units sold in the last 14 days" always means orders that weren't refunded, placed after now minus this,
 * in the generator, Today and Inventory alike.
 */
export const SALES_WINDOW_MS = 14 * 86_400_000;

type StockLevel = { stock: number; reorderPoint: number };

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

/** Restock's default: enough to reach twice the reorder point, and at least 1 unit. */
export function restockDefault({ stock, reorderPoint }: StockLevel): number {
  return Math.max(1, 2 * reorderPoint - stock);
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

  const centsByDay = new Map<string, number>();
  for (const order of orders) {
    const placed = order.placedAt.getTime();
    if (order.status === "refunded" || placed < lastWeekStart.getTime() || placed > now.getTime()) continue;
    const day = storeDate(order.placedAt);
    centsByDay.set(day, (centsByDay.get(day) ?? 0) + order.totalCents);
  }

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
