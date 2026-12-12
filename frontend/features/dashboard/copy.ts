import type { OrderStatus } from "@/db/schema/dashboard";
import { formatShortDay } from "./time";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  to_pack: "To pack",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  refunded: "Refunded",
};

export const BUSY_MESSAGE = "The demo is busy right now. Please try again in a few minutes.";
export const EXPIRED_TITLE = "Your demo copy has expired";
export const EXPIRED_TEXT = "Copies last 24 hours. A new one starts with fresh sample data.";
export const START_TEXT =
  "Dotwell is a demo store with sample data. You get your own copy to change as you like. It resets after 24 hours.";

/** The line under the "Orders to pack" count. */
export function packSummary(count: number, overdue: number, dueToday: number): string {
  if (count === 0) return "All caught up.";
  const overdueText = `${overdue} ${overdue === 1 ? "is" : "are"} overdue`;
  const todayText = `${dueToday} must ship today`;
  if (overdue > 0 && dueToday > 0) return `${overdueText} and ${todayText}.`;
  if (overdue > 0) return `${overdueText}.`;
  if (dueToday > 0) return `${todayText}.`;
  return "None are due today.";
}

/** The line under the "Products running low" count: those already out of stock, then those about to be. */
export function lowSummary(count: number, soon: number, out: number): string {
  if (count === 0) return "Nothing is running low.";
  const outText = `${out} ${out === 1 ? "is" : "are"} out of stock`;
  if (out > 0 && soon > 0) return `${outText} and ${soon} will sell out within 3 days.`;
  if (out > 0) return `${outText}.`;
  if (soon === 0) return "None will sell out within 3 days.";
  return `${soon} will sell out within 3 days at the current pace.`;
}

/** Days of stock left in words, such as "about 9 days". */
export function coverLabel(stock: number, days: number | null): string {
  if (stock <= 0) return "Out of stock";
  if (days === null) return "No sales in 14 days";
  if (days < 1) return "less than a day";
  const rounded = Math.round(days);
  return rounded === 1 ? "about 1 day" : `about ${rounded} days`;
}

export type ShipByTone = "danger" | "mark" | "plain";

/** How an order still to pack shows its ship-by date: overdue in red, today highlighted, otherwise the day. */
export function shipByLabel(shipBy: string, today: string): { text: string; tone: ShipByTone } {
  if (shipBy < today) return { text: "Overdue", tone: "danger" };
  if (shipBy === today) return { text: "Ship today", tone: "mark" };
  return { text: formatShortDay(shipBy), tone: "plain" };
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatMoney(cents: number): string {
  return dollars.format(cents / 100);
}

const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Whole dollars for a headline figure, such as "$4,960", rounded half up. */
export function formatDollars(cents: number): string {
  return wholeDollars.format(Math.round(cents / 100));
}

/** "Up 15% on last week", "Down 4% on the previous 7 days" or "Unchanged from last week". */
export function changeLabel(pct: number | null, versus: string): string {
  if (pct === null) return `Nothing to compare with ${versus}`;
  if (pct > 0) return `Up ${pct}% on ${versus}`;
  if (pct < 0) return `Down ${-pct}% on ${versus}`;
  return `Unchanged from ${versus}`;
}
