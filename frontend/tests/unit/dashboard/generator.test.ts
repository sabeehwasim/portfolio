// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CATALOG, plannerYear } from "@/features/dashboard/data/catalog";
import { generateStore, unitsSold } from "@/features/dashboard/generator";
import { daysOfCover, isRunningLow, SALES_WINDOW_MS, sellsOutSoon, weekSales } from "@/features/dashboard/metrics";
import { addDays, daysBetween, startOfStoreDay, storeDate } from "@/features/dashboard/time";

const HOUR_MS = 3_600_000;

/** Every 7 hours across the 1 November clock change, which lands on every weekday and every hour. */
function everySevenHours(fromIso: string, toIso: string): string[] {
  const moments: string[] = [];
  for (let t = Date.parse(fromIso); t <= Date.parse(toIso); t += 7 * HOUR_MS) moments.push(new Date(t).toISOString());
  return moments;
}

const NOWS = [
  ...everySevenHours("2026-10-26T00:00:00Z", "2026-11-16T00:00:00Z"),
  "2026-12-14T05:05:00.000Z", // Monday 00:05 in New York: this week has barely started
  "2026-12-14T04:55:00.000Z", // Sunday 23:55
  "2027-03-14T06:30:00.000Z", // the night the clocks go forward
  "2026-12-11T03:30:00.000Z",
];

const NOW = new Date("2026-12-11T15:00:00Z");

describe.each(NOWS)("a copy made at %s", (iso) => {
  const now = new Date(iso);
  const seed = generateStore(now);
  const today = storeDate(now);

  it("has 10 to 16 orders to pack, exactly 1 overdue and at least 1 due today", () => {
    const toPack = seed.orders.filter((o) => o.status === "to_pack");
    expect(toPack.length).toBeGreaterThanOrEqual(10);
    expect(toPack.length).toBeLessThanOrEqual(16);
    expect(toPack.filter((o) => o.shipBy < today)).toHaveLength(1);
    expect(toPack.filter((o) => o.shipBy === today).length).toBeGreaterThanOrEqual(1);
  });

  it("has 5 to 7 products running low, exactly 2 selling out within 3 days, none out of stock", () => {
    const sold = unitsSold(seed, new Date(now.getTime() - SALES_WINDOW_MS), now);
    const low = seed.products.filter((p) => isRunningLow(p));
    expect(low.length).toBeGreaterThanOrEqual(5);
    expect(low.length).toBeLessThanOrEqual(7);
    const soon = seed.products.filter((p) => sellsOutSoon(daysOfCover(p.stock, sold.get(p.id) ?? 0)));
    expect(soon.map((p) => p.sku)).toHaveLength(2);
    expect(seed.products.filter((p) => p.stock <= 0)).toEqual([]);
  });

  it("shows sales this week up 10 to 20% on the same span last week", () => {
    const { changePct } = weekSales(seed.orders, now);
    expect(changePct).not.toBeNull();
    expect(changePct).toBeGreaterThanOrEqual(10);
    expect(changePct).toBeLessThanOrEqual(20);
  });

  it("has only delivered or refunded orders older than 5 days, and 3 to 20 refunds", () => {
    const old = seed.orders.filter((o) => daysBetween(storeDate(o.placedAt), today) > 5);
    expect(old.filter((o) => o.status !== "delivered" && o.status !== "refunded")).toEqual([]);
    const refunds = seed.orders.filter((o) => o.status === "refunded").length;
    expect(refunds).toBeGreaterThanOrEqual(3);
    expect(refunds).toBeLessThanOrEqual(20);
  });

  it("keeps every order inside the last 60 days, with ship-by 2 store days after placing", () => {
    const earliest = startOfStoreDay(addDays(today, -59)).getTime();
    const wrong = seed.orders.filter(
      (o) =>
        o.placedAt.getTime() < earliest ||
        o.placedAt.getTime() > now.getTime() ||
        o.shipBy !== addDays(storeDate(o.placedAt), 2) ||
        o.statusChangedAt.getTime() < o.placedAt.getTime() ||
        o.statusChangedAt.getTime() > now.getTime(),
    );
    expect(wrong).toEqual([]);
  });

  it("adds up every order's total from its 1 to 4 items at catalog prices", () => {
    const price = new Map(seed.products.map((p) => [p.id, p.priceCents]));
    const total = new Map<number, number>();
    const products = new Map<number, Set<number>>();
    for (const item of seed.items) {
      expect(item.unitPriceCents).toBe(price.get(item.productId));
      total.set(item.orderId, (total.get(item.orderId) ?? 0) + item.quantity * item.unitPriceCents);
      products.set(item.orderId, (products.get(item.orderId) ?? new Set()).add(item.productId));
    }
    expect(seed.orders.filter((o) => total.get(o.id) !== o.totalCents)).toEqual([]);
    const lineCounts = seed.items.reduce((n, item) => n.set(item.orderId, (n.get(item.orderId) ?? 0) + 1), new Map());
    expect(seed.orders.filter((o) => (lineCounts.get(o.id) ?? 0) < 1 || lineCounts.get(o.id) > 4)).toEqual([]);
    // Each product appears once per order, as the order_items primary key requires.
    expect(seed.orders.filter((o) => products.get(o.id)?.size !== lineCounts.get(o.id))).toEqual([]);
  });

  it("never piles more than 3 of one product into an order, even when the week is minutes old", () => {
    expect(seed.items.filter((item) => item.quantity < 1 || item.quantity > 3)).toEqual([]);
  });
});

it("makes the same store for the same moment", () => {
  expect(generateStore(NOW)).toEqual(generateStore(NOW));
});

it("names the planner for the coming year from September", () => {
  expect(plannerYear(new Date("2026-08-31T16:00:00Z"))).toBe(2026);
  expect(plannerYear(new Date("2026-09-01T16:00:00Z"))).toBe(2027);
  expect(generateStore(NOW).products.map((p) => p.name)).toContain("2027 Weekly Planner");
});

it("makes 40 products, 360 to 480 orders and 800 to 1,300 items", () => {
  const seed = generateStore(NOW);
  expect(seed.products).toHaveLength(40);
  expect(seed.orders.length).toBeGreaterThanOrEqual(360);
  expect(seed.orders.length).toBeLessThanOrEqual(480);
  expect(seed.items.length).toBeGreaterThanOrEqual(800);
  expect(seed.items.length).toBeLessThanOrEqual(1300);
});

it("numbers products in catalog order and orders from 10001 in the order they were placed", () => {
  const seed = generateStore(NOW);
  expect(seed.products.map((p) => p.sku)).toEqual(CATALOG.map((c) => c.sku));
  expect(seed.products.map((p) => p.id)).toEqual(CATALOG.map((_, i) => i + 1));
  expect(seed.orders.map((o) => o.id)).toEqual(seed.orders.map((_, i) => i + 1));
  expect(seed.orders.map((o) => o.number)).toEqual(seed.orders.map((o) => 10000 + o.id));
  const placed = seed.orders.map((o) => o.placedAt.getTime());
  expect(placed).toEqual([...placed].sort((a, b) => a - b));
});

it("keeps a catalog the generator and the CSV import can rely on", () => {
  expect(new Set(CATALOG.map((c) => c.category))).toEqual(
    new Set(["Planners", "Notebooks", "Pens", "Washi tape", "Desk accessories", "Gift boxes"]),
  );
  expect(CATALOG.filter((c) => !/^[A-Z0-9-]+$/.test(c.sku))).toEqual([]);
  expect(new Set(CATALOG.map((c) => c.sku)).size).toBe(CATALOG.length);
  // Week-over-week tuning adds the cheapest product a unit at a time; each unit must stay a small step.
  expect(Math.min(...CATALOG.map((c) => c.priceCents))).toBeLessThanOrEqual(300);
  expect(CATALOG.filter((c) => c.name === "{year} Weekly Planner")).toHaveLength(1);
});
