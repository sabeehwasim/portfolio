// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { OrderStatus } from "@/db/schema/dashboard";
import {
  daysOfCover,
  isRunningLow,
  percentChange,
  restockDefault,
  salesCents,
  sellsOutSoon,
  stockState,
  weekSales,
} from "@/features/dashboard/metrics";

function sale(placedAt: string, totalCents: number, status: OrderStatus = "delivered") {
  return { placedAt: new Date(placedAt), totalCents, status };
}

describe("stock maths", () => {
  it("turns 14 days of sales into days of stock left", () => {
    expect(daysOfCover(6, 28)).toBe(3); // 28 in 14 days is 2 a day
    expect(daysOfCover(5, 0)).toBeNull(); // no sales, so no pace to divide by
  });

  it("counts 3 days or fewer as selling out soon", () => {
    expect([sellsOutSoon(3), sellsOutSoon(3.01), sellsOutSoon(null)]).toEqual([true, false, false]);
  });

  it("treats the reorder point itself as low, and zero as out of stock", () => {
    expect([
      stockState({ stock: 0, reorderPoint: 5 }),
      stockState({ stock: 5, reorderPoint: 5 }),
      stockState({ stock: 6, reorderPoint: 5 }),
    ]).toEqual(["out", "low", "ok"]);
    expect([
      isRunningLow({ stock: 0, reorderPoint: 5 }),
      isRunningLow({ stock: 5, reorderPoint: 5 }),
      isRunningLow({ stock: 6, reorderPoint: 5 }),
    ]).toEqual([true, true, false]);
  });

  it("suggests restocking to twice the reorder point, and never fewer than 1 unit", () => {
    expect(restockDefault({ stock: 3, reorderPoint: 10 })).toBe(17);
    expect(restockDefault({ stock: 25, reorderPoint: 10 })).toBe(1);
  });

  it("never suggests more than one restock may add, or more than stock can hold", () => {
    expect(restockDefault({ stock: 0, reorderPoint: 50_000 })).toBe(10_000);
    expect(restockDefault({ stock: 99_995, reorderPoint: 100_000 })).toBe(5);
    expect(restockDefault({ stock: 100_000, reorderPoint: 100_000 })).toBe(1);
  });
});

describe("sales maths", () => {
  it("rounds a change to a whole percent, and gives none against zero", () => {
    expect(percentChange(11500, 10000)).toBe(15);
    expect(percentChange(5, 0)).toBeNull();
  });

  it("counts orders placed at either end of the span, and never refunds", () => {
    const from = new Date("2026-12-01T05:00:00Z");
    const to = new Date("2026-12-02T05:00:00Z");
    expect(
      salesCents(
        [
          sale("2026-12-01T05:00:00Z", 100),
          sale("2026-12-02T05:00:00Z", 20),
          sale("2026-12-01T12:00:00Z", 3, "refunded"),
          sale("2026-12-02T05:00:01Z", 4000),
        ],
        from,
        to,
      ),
    ).toBe(120);
  });

  it("compares this week with the same span last week", () => {
    const now = new Date("2026-12-09T17:00:00Z"); // Wednesday noon in New York
    const w = weekSales(
      [
        sale("2026-12-07T15:00:00Z", 10000), // this Monday
        sale("2026-11-30T15:00:00Z", 8000), // last Monday, inside the span
        sale("2026-12-02T18:00:00Z", 5000), // last Wednesday 1 PM, after the span
        sale("2026-12-08T15:00:00Z", 4000, "refunded"),
      ],
      now,
    );
    expect([w.thisWeekCents, w.lastWeekCents, w.changePct]).toEqual([10000, 8000, 25]);
    expect(w.days.map((d) => d.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(w.days[0].cents).toBe(10000);
    expect(w.days[1].cents).toBe(0); // the only Tuesday order was refunded
    expect(w.days[3].cents).toBeNull();
    expect(w.days[2].ghostCents).toBe(5000);
  });
});
