import type { OrderStatus, orderItems, orders, products } from "@/db/schema/dashboard";
import { CATALOG, plannerYear } from "./data/catalog";
import { CITIES, FIRST_NAMES, LAST_NAMES } from "./data/people";
import { SALES_WINDOW_MS } from "./metrics";
import { mulberry32 } from "@/lib/random";
import { addDays, atStoreTime, daysBetween, sameTimeDaysAgo, startOfStoreDay, storeDate, weekStart } from "./time";

export type ProductSeed = Omit<typeof products.$inferInsert, "sandboxId">;
export type OrderSeed = Omit<typeof orders.$inferInsert, "sandboxId">;
export type ItemSeed = Omit<typeof orderItems.$inferInsert, "sandboxId">;
export type StoreSeed = { products: ProductSeed[]; orders: OrderSeed[]; items: ItemSeed[] };

/** Every copy draws from this one random stream, so two copies made at the same moment are identical. */
export const DOTWELL_SEED = 20261211;

const HOUR_MS = 3_600_000;
const HISTORY_DAYS = 60;
const ORDERS_PER_DAY = 7;
/** The weekly rhythm, Sunday first: busiest on Sunday and Monday, quietest on Saturday. Averages 1. */
const WEEKDAY_FACTOR = [1.15, 1.1, 1, 0.95, 1, 0.95, 0.85];
/** How likely an order is in each hour from 7 AM to 10 PM: a morning rise, lunch and an evening peak. */
const HOUR_WEIGHTS = [2, 3, 4, 5, 6, 7, 7, 6, 5, 5, 6, 8, 9, 8, 6, 3];
const FIRST_HOUR = 7;
const LAST_WEEK_FLOOR_CENTS = 5000;
/** How many drawn orders too big to fit the week-over-week band are skipped before units take over. */
const WHOLE_ORDER_TRIES = 8;
/** Top-up units never take a line above the most a drawn order has of one product. */
const MAX_UNITS_PER_LINE = 3;
const MIN_TO_PACK = 10;
const MAX_TO_PACK = 16;
/** Orders placed this recently are always still to pack. */
const RECENT_MS = 3 * HOUR_MS;
/** Hours from placing an order to reaching its status, before the cap. */
const STATUS_DELAY_HOURS: Record<Exclude<OrderStatus, "to_pack">, readonly [number, number]> = {
  packed: [1, 18],
  shipped: [18, 40],
  delivered: [48, 120],
  refunded: [96, 240],
};

type Rand = () => number;
type Line = { productId: number; quantity: number };
type Draft = { placedAt: Date; day: string; lines: Line[]; status: OrderStatus; statusChangedAt: Date };
type Span = { from: Date; to: Date };

const priceOf = (productId: number): number => CATALOG[productId - 1].priceCents;
const totalOf = (lines: Line[]): number => lines.reduce((sum, l) => sum + l.quantity * priceOf(l.productId), 0);
const byPlacedAt = (a: Draft, b: Draft): number => a.placedAt.getTime() - b.placedAt.getTime();
const inSpan = (instant: Date, span: Span): boolean =>
  instant.getTime() >= span.from.getTime() && instant.getTime() <= span.to.getTime();
const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];
/** The cheapest product's id; the first in catalog order on a tie. */
const CHEAPEST_ID = CATALOG.reduce((best, entry, i) => (entry.priceCents < CATALOG[best].priceCents ? i : best), 0) + 1;

/**
 * A fresh Dotwell store whose dates are all relative to `now`, so it always looks current. The first screen
 * always tells a story: see the guarantees in the dashboard spec, which the generator tests check.
 */
export function generateStore(now: Date): StoreSeed {
  const rand = mulberry32(DOTWELL_SEED);
  const today = storeDate(now);
  const drafts = drawOrders(rand, now, today);
  tuneWeekOverWeek(rand, drafts, now, today);
  drafts.sort(byPlacedAt);
  setStatuses(rand, drafts, now, today);

  const orderSeeds: OrderSeed[] = [];
  const items: ItemSeed[] = [];
  drafts.forEach((draft, index) => {
    const id = index + 1;
    for (const { productId, quantity } of draft.lines) {
      items.push({ orderId: id, productId, quantity, unitPriceCents: priceOf(productId) });
    }
    orderSeeds.push({
      id,
      number: 10000 + id,
      customerName: "",
      shipCity: "",
      status: draft.status,
      placedAt: draft.placedAt,
      shipBy: addDays(draft.day, 2),
      statusChangedAt: draft.statusChangedAt,
      totalCents: totalOf(draft.lines),
    });
  });

  const sold = unitsSold({ products: [], orders: orderSeeds, items }, new Date(now.getTime() - SALES_WINDOW_MS), now);
  const levels = stockLevels(rand, sold);
  for (const order of orderSeeds) {
    order.customerName = `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`;
    order.shipCity = pick(rand, CITIES);
  }

  const year = String(plannerYear(now));
  const productSeeds: ProductSeed[] = CATALOG.map((entry, i) => ({
    id: i + 1,
    sku: entry.sku,
    name: entry.name.replace("{year}", year),
    variant: entry.variant,
    category: entry.category,
    colour: entry.colour,
    priceCents: entry.priceCents,
    ...levels[i],
  }));
  return { products: productSeeds, orders: orderSeeds, items };
}

/** Units sold per product id, from orders placed after `from` up to and including `to`. Refunds never count. */
export function unitsSold(seed: StoreSeed, from: Date, to: Date): Map<number, number> {
  const counted = new Set<number>();
  for (const order of seed.orders) {
    const placed = order.placedAt.getTime();
    if (order.status !== "refunded" && placed > from.getTime() && placed <= to.getTime()) counted.add(order.id);
  }
  const units = new Map<number, number>();
  for (const item of seed.items) {
    if (counted.has(item.orderId)) units.set(item.productId, (units.get(item.productId) ?? 0) + item.quantity);
  }
  return units;
}

function pickIndex(rand: Rand, weights: readonly number[]): number {
  let r = rand() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** 1 to 4 different products, picked by catalog weight; mostly 1 of each, sometimes 2 or 3. */
function drawLines(rand: Rand): Line[] {
  const weights = CATALOG.map((entry) => entry.weight);
  const count = 1 + Math.floor(rand() * 4);
  const lines: Line[] = [];
  for (let n = 0; n < count; n++) {
    const index = pickIndex(rand, weights);
    weights[index] = 0;
    const q = rand();
    lines.push({ productId: index + 1, quantity: q < 0.8 ? 1 : q < 0.95 ? 2 : 3 });
  }
  return lines;
}

/** Milliseconds past midnight, on the daytime curve and to the whole second. */
function drawTimeOfDay(rand: Rand): number {
  const hour = FIRST_HOUR + pickIndex(rand, HOUR_WEIGHTS);
  return hour * HOUR_MS + Math.floor(rand() * 3600) * 1000;
}

/**
 * A daytime moment inside the span. A span with little or no daytime in it (early on a Monday, say) gets any
 * moment in it, to the whole second; `span.from` is always a store midnight, so that stays inside.
 */
function momentIn(rand: Rand, span: Span): Date {
  const firstDay = storeDate(span.from);
  const days = daysBetween(firstDay, storeDate(span.to)) + 1;
  for (let attempt = 0; attempt < 10; attempt++) {
    const moment = atStoreTime(addDays(firstDay, Math.floor(rand() * days)), drawTimeOfDay(rand));
    if (inSpan(moment, span)) return moment;
  }
  const length = span.to.getTime() - span.from.getTime();
  return new Date(span.from.getTime() + Math.floor((rand() * (length + 1)) / 1000) * 1000);
}

function newDraft(placedAt: Date, lines: Line[]): Draft {
  return { placedAt, day: storeDate(placedAt), lines, status: "to_pack", statusChangedAt: placedAt };
}

/** About 7 orders a day for 60 days, with a weekly rhythm, a gentle upward trend and some noise. */
function drawOrders(rand: Rand, now: Date, today: string): Draft[] {
  const times: Date[] = [];
  for (let back = HISTORY_DAYS - 1; back >= 0; back--) {
    const day = addDays(today, -back);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const trend = 0.9 + (0.2 * (HISTORY_DAYS - 1 - back)) / (HISTORY_DAYS - 1);
    const noise = (rand() * 2 - 1) * 1.5;
    const count = Math.max(5, Math.round(ORDERS_PER_DAY * WEEKDAY_FACTOR[weekday] * trend + noise));
    for (let i = 0; i < count; i++) {
      const placedAt = atStoreTime(day, drawTimeOfDay(rand));
      if (placedAt.getTime() <= now.getTime()) times.push(placedAt);
    }
  }
  times.sort((a, b) => a.getTime() - b.getTime());
  return times.map((placedAt) => newDraft(placedAt, drawLines(rand)));
}

/**
 * Brings this week (Monday to now) to 10–20% above the same span last week. Extra orders close most of the
 * gap, as a busier week would. Single units finish it; each is too small to jump over the 10-point band.
 */
function tuneWeekOverWeek(rand: Rand, drafts: Draft[], now: Date, today: string): void {
  const monday = weekStart(today);
  const thisWeek: Span = { from: startOfStoreDay(monday), to: now };
  const lastWeek: Span = { from: startOfStoreDay(addDays(monday, -7)), to: sameTimeDaysAgo(now, 7) };
  const centsIn = (span: Span) =>
    drafts.reduce((sum, d) => (inSpan(d.placedAt, span) ? sum + totalOf(d.lines) : sum), 0);
  const add = (lines: Line[], span: Span) => {
    drafts.push(newDraft(momentIn(rand, span), lines));
    return totalOf(lines);
  };

  let a = centsIn(thisWeek);
  let b = centsIn(lastWeek);
  while (b < LAST_WEEK_FLOOR_CENTS) b += add(drawLines(rand), lastWeek);
  if (!drafts.some((d) => inSpan(d.placedAt, thisWeek))) a += add(drawLines(rand), thisWeek);

  // Whole orders, each only if it leaves this week at most 15% up (or, below, at least 15% up). Orders vary
  // a lot in size, so a few that don't fit are skipped before units take over.
  for (let misses = 0; 10 * a < 11 * b && misses < WHOLE_ORDER_TRIES; ) {
    const lines = drawLines(rand);
    if (20 * (a + totalOf(lines)) > 23 * b) misses++;
    else a += add(lines, thisWeek);
  }
  for (let misses = 0; 5 * a > 6 * b && misses < WHOLE_ORDER_TRIES; ) {
    const lines = drawLines(rand);
    if (20 * a < 23 * (b + totalOf(lines))) misses++;
    else b += add(lines, lastWeek);
  }

  // Single units, each worth at most the cheapest product or 5% of last week: under 7 points of the ratio.
  const limit = Math.max(priceOf(CHEAPEST_ID), Math.floor(b / 20));
  const addUnitThisWeek = unitAdder(rand, drafts, thisWeek, limit);
  while (10 * a < 11 * b) a += addUnitThisWeek();
  const addUnitLastWeek = unitAdder(rand, drafts, lastWeek, limit);
  while (5 * a > 6 * b) b += addUnitLastWeek();
}

/**
 * Adds one unit at a time to the span's orders, newest first and cycling: 1 more of the order's cheapest
 * line priced within `limit` (up to 3 of a product), or else a new line of the cheapest such product while
 * the order has fewer than 4 lines. When no order can take a unit, it becomes a small order of its own.
 * Each call returns the cents it added.
 */
function unitAdder(rand: Rand, drafts: Draft[], span: Span, limit: number): () => number {
  const byPrice = (x: number, y: number) => priceOf(x) - priceOf(y) || x - y;
  const cheap = CATALOG.map((_, i) => i + 1)
    .filter((id) => priceOf(id) <= limit)
    .sort(byPrice);
  const queue = drafts.filter((d) => inSpan(d.placedAt, span)).sort(byPlacedAt).reverse();
  const addTo = (draft: Draft): number | null => {
    const line = draft.lines
      .filter((l) => l.quantity < MAX_UNITS_PER_LINE && priceOf(l.productId) <= limit)
      .sort((x, y) => byPrice(x.productId, y.productId))[0];
    if (line) {
      line.quantity += 1;
      return priceOf(line.productId);
    }
    // `cheap` holds at least the four washi tapes, so an order with fewer than 4 lines lacks one of them.
    const productId = cheap.find((id) => !draft.lines.some((l) => l.productId === id));
    if (draft.lines.length >= 4 || productId === undefined) return null;
    draft.lines.push({ productId, quantity: 1 });
    return priceOf(productId);
  };

  let next = 0;
  return () => {
    for (let tried = 0; tried < queue.length; tried++) {
      const cents = addTo(queue[next]);
      next = (next + 1) % queue.length;
      if (cents !== null) return cents;
    }
    const draft = newDraft(momentIn(rand, span), [{ productId: cheap[0], quantity: 1 }]);
    drafts.push(draft);
    queue.push(draft);
    return priceOf(cheap[0]);
  };
}

function defaultStatus(rand: Rand, age: number, recent: boolean): OrderStatus {
  if (age >= 6) return "delivered";
  if (age >= 3) return rand() < (age - 2) / 4 ? "delivered" : "shipped";
  if (age === 2) return rand() < 0.7 ? "shipped" : "packed";
  if (age === 1 && !recent) return rand() < 0.4 ? "packed" : "to_pack";
  return "to_pack";
}

/** Statuses by age in store days, a few old refunds, then a packing queue of 10 to 16 with 1 overdue. */
function setStatuses(rand: Rand, drafts: Draft[], now: Date, today: string): void {
  const ageOf = (d: Draft) => daysBetween(d.day, today);
  const isRecent = (d: Draft) => now.getTime() - d.placedAt.getTime() < RECENT_MS;
  for (const draft of drafts) draft.status = defaultStatus(rand, ageOf(draft), isRecent(draft));

  // 3% of orders at least 15 days old: outside both weeks compared and the 14-day sales window.
  const old = drafts.filter((d) => ageOf(d) >= 15);
  for (let left = Math.round(old.length * 0.03); left > 0; left--) {
    old.splice(Math.floor(rand() * old.length), 1)[0].status = "refunded";
  }

  // Repair the queue by flipping statuses only. The newest order from 3 days ago is the one overdue order;
  // the newest from 2 days ago must ship today.
  const overdue = drafts.findLast((d) => ageOf(d) === 3);
  const dueToday = drafts.findLast((d) => ageOf(d) === 2);
  if (overdue) overdue.status = "to_pack";
  if (dueToday) dueToday.status = "to_pack";
  const flippable = drafts.filter((d) => d !== overdue && d !== dueToday && ageOf(d) <= 2 && !isRecent(d));
  let toPack = drafts.filter((d) => d.status === "to_pack").length;
  for (const draft of flippable.toReversed()) {
    if (toPack >= MIN_TO_PACK) break;
    if (draft.status !== "to_pack") {
      draft.status = "to_pack";
      toPack++;
    }
  }
  for (const draft of flippable) {
    if (toPack <= MAX_TO_PACK) break;
    if (draft.status === "to_pack") {
      draft.status = "packed";
      toPack--;
    }
  }

  for (const draft of drafts) {
    if (draft.status === "to_pack") continue; // its status changed when it was placed
    const [low, high] = STATUS_DELAY_HOURS[draft.status];
    const delay = (low + rand() * (high - low)) * HOUR_MS;
    // Capped short of now, so a copy's orders don't all seem to have changed the moment it was made.
    const elapsed = now.getTime() - draft.placedAt.getTime();
    const ms = Math.floor(Math.min(delay, elapsed * 0.9) / 1000) * 1000;
    draft.statusChangedAt = new Date(draft.placedAt.getTime() + ms);
  }
}

/**
 * Stock for each product (in catalog order) from its units sold in the last 14 days. 5 to 7 products are
 * running low; the 2 best sellers among them sell out within 3 days; nothing is out of stock.
 */
function stockLevels(rand: Rand, sold: Map<number, number>): { stock: number; reorderPoint: number }[] {
  const units = CATALOG.map((_, i) => sold.get(i + 1) ?? 0);
  const candidates = units.flatMap((u, i) => (u >= 5 ? [i] : []));
  const lowCount = Math.min(candidates.length, 5 + Math.floor(rand() * 3));
  const low: number[] = [];
  for (let n = 0; n < lowCount; n++) low.push(candidates.splice(Math.floor(rand() * candidates.length), 1)[0]);
  const fastest = low.toSorted((x, y) => units[y] - units[x] || x - y).slice(0, 2);

  return units.map((u, i) => {
    const pace = u / 14; // units a day
    const reorderPoint = Math.max(6, u);
    const threeDays = Math.floor((3 * u) / 14);
    let stock: number;
    if (fastest.includes(i)) stock = Math.min(threeDays, Math.max(1, Math.floor(pace * (1 + 1.8 * rand()))));
    else if (low.includes(i)) stock = threeDays + 1 + Math.floor(rand() * 4 * pace);
    else stock = reorderPoint + 5 + Math.floor(rand() * 30 * pace);
    return { stock, reorderPoint };
  });
}
