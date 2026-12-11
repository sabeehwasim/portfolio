// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { orders } from "@/db/schema";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema/order-statuses";
import { periodReport, type ReportOrder } from "@/features/dashboard/metrics";
import { parseReportDays } from "@/features/dashboard/params";
import { getReport } from "@/features/dashboard/queries/reports";
import { createSandbox } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const PRODUCTS = [
  { id: 1, name: "2027 Weekly Planner", variant: "Sage", colour: "#8FA98A" },
  { id: 2, name: "Gel Pen 0.5", variant: "Black", colour: "#23262B" },
  { id: 3, name: "Dot Grid Notebook A5", variant: "Clay", colour: "#B86F52" },
  { id: 4, name: "Washi Tape", variant: "Mint", colour: "#A8D5C2" },
  { id: 5, name: "Pocket Notebooks, 3 pack", variant: "Kraft", colour: "#C4A47C" },
  { id: 6, name: "Sticky Notes", variant: "Yellow", colour: "#F2D45C" },
  { id: 7, name: "Fountain Pen", variant: "Teal", colour: "#2F6F73" },
];

/** One order of a single line, so its total is that line's. */
function order(placedAt: string, totalCents: number, status: OrderStatus = "delivered", productId = 1): ReportOrder {
  return { placedAt: new Date(placedAt), totalCents, status, lines: [{ productId, quantity: 1, unitPriceCents: totalCents }] };
}

describe("a period's report", () => {
  it("compares a period with the same span before it", () => {
    const r = periodReport(
      [
        order("2026-12-10T15:00:00Z", 10000),
        order("2026-12-11T14:00:00Z", 5000),
        order("2026-12-09T15:00:00Z", 7000, "refunded"),
        order("2026-12-01T15:00:00Z", 8000),
        order("2026-12-04T18:00:00Z", 3000), // 1 PM on Dec 4, after the previous span ends at noon
      ],
      PRODUCTS,
      NOW,
      7,
    );
    expect(r.days).toBe(7);
    expect(r.revenue).toEqual({ current: 15000, previous: 8000, changePct: 88 });
    expect(r.orders).toEqual({ current: 2, previous: 1, changePct: 100 });
    expect(r.averageOrder).toEqual({ current: 7500, previous: 8000, changePct: -6 });
    expect(r.byDay).toHaveLength(7);
    expect(r.byDay[0]).toEqual({ date: "2026-12-05", cents: 0, ghostCents: 0 });
    expect(r.byDay.at(-1)).toEqual({ date: "2026-12-11", cents: 5000, ghostCents: 3000 });
    const counts: Partial<Record<OrderStatus, number>> = { delivered: 2, refunded: 1 };
    expect(r.byStatus).toEqual(ORDER_STATUSES.map((status) => ({ status, count: counts[status] ?? 0 })));
  });

  it("ranks up to 5 products by revenue in the period, leaving out refunds and earlier orders", () => {
    const line = (productId: number, quantity: number, unitPriceCents: number) => ({ productId, quantity, unitPriceCents });
    const r = periodReport(
      [
        { placedAt: new Date("2026-12-10T15:00:00Z"), totalCents: 2500, status: "delivered", lines: [line(1, 2, 1000), line(2, 1, 500)] },
        {
          placedAt: new Date("2026-12-09T15:00:00Z"),
          totalCents: 3900,
          status: "shipped",
          lines: [line(3, 1, 3000), line(4, 1, 400), line(5, 1, 300), line(6, 1, 200)],
        },
        { placedAt: new Date("2026-12-08T15:00:00Z"), totalCents: 81000, status: "refunded", lines: [line(7, 9, 9000)] },
        { placedAt: new Date("2026-12-01T15:00:00Z"), totalCents: 81000, status: "delivered", lines: [line(7, 9, 9000)] },
      ],
      PRODUCTS,
      NOW,
      7,
    );
    expect(r.topProducts.map((p) => [p.productId, p.cents])).toEqual([
      [3, 3000],
      [1, 2000],
      [2, 500],
      [4, 400],
      [5, 300],
    ]);
    expect(r.topProducts[1]).toEqual({ productId: 1, name: "2027 Weekly Planner", variant: "Sage", colour: "#8FA98A", cents: 2000 });
  });

  it("has nothing to compare and an average of 0 when no orders came in", () => {
    const r = periodReport([order("2026-12-10T15:00:00Z", 4000, "refunded")], PRODUCTS, NOW, 7);
    expect(r.revenue).toEqual({ current: 0, previous: 0, changePct: null });
    expect(r.averageOrder).toEqual({ current: 0, previous: 0, changePct: null });
    expect(r.topProducts).toEqual([]);
  });
});

describe("reports from the database", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("reports a fresh copy, with tile revenue equal to the bars' sum", async () => {
    const id = await createSandbox(db, NOW);
    const r = await getReport(db, id, NOW, 30);

    expect(r.days).toBe(30);
    expect(r.byDay).toHaveLength(30);
    expect(r.byDay.at(-1)?.date).toBe("2026-12-11");
    expect(r.revenue.current).toBeGreaterThan(0);
    expect(r.revenue.current).toBe(r.byDay.reduce((sum, day) => sum + day.cents, 0));
    expect(r.revenue.previous).toBeGreaterThan(0);
    expect(r.orders.current).toBeGreaterThan(0);
    expect(r.topProducts).toHaveLength(5);
    expect(r.topProducts.reduce((sum, product) => sum + product.cents, 0)).toBeLessThanOrEqual(r.revenue.current);
    expect(r.byStatus.reduce((sum, row) => sum + row.count, 0)).toBeGreaterThanOrEqual(r.orders.current);

    expect((await getReport(db, id, NOW, 7)).byDay).toHaveLength(7);
  });

  it("reads only its own copy", async () => {
    const a = await createSandbox(db, NOW);
    const b = await createSandbox(db, NOW);
    const before = await getReport(db, b, NOW, 7);

    await db.update(orders).set({ status: "refunded" }).where(eq(orders.sandboxId, a));

    expect((await getReport(db, a, NOW, 7)).revenue.current).toBe(0);
    expect(await getReport(db, b, NOW, 7)).toEqual(before);
  });
});

describe("the report's URL", () => {
  it("shows 30 days only when asked, and 7 otherwise", () => {
    expect(parseReportDays({ period: "30" })).toBe(30);
    expect(parseReportDays({ period: ["30", "7"] })).toBe(30);
    expect(parseReportDays({ period: "90" })).toBe(7);
    expect(parseReportDays({})).toBe(7);
  });
});
