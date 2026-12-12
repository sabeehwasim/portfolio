// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  changeLabel,
  coverLabel,
  formatDollars,
  formatMoney,
  lowSummary,
  packSummary,
  shipByLabel,
} from "@/features/dashboard/copy";

describe("Today's summaries", () => {
  it("sums up the packing queue with the right verb for one or many", () => {
    expect(packSummary(0, 0, 0)).toBe("All caught up.");
    expect(packSummary(12, 1, 1)).toBe("1 is overdue and 1 must ship today.");
    expect(packSummary(12, 2, 0)).toBe("2 are overdue.");
    expect(packSummary(12, 0, 3)).toBe("3 must ship today.");
    expect(packSummary(4, 0, 0)).toBe("None are due today.");
  });

  it("sums up the products running low", () => {
    expect(lowSummary(6, 2, 0)).toBe("2 will sell out within 3 days at the current pace.");
    expect(lowSummary(6, 0, 0)).toBe("None will sell out within 3 days.");
    expect(lowSummary(0, 0, 0)).toBe("Nothing is running low.");
  });

  it("a product with no stock reads as out of stock, apart from those about to sell out", () => {
    expect(lowSummary(6, 2, 1)).toBe("1 is out of stock and 2 will sell out within 3 days.");
    expect(lowSummary(6, 0, 3)).toBe("3 are out of stock.");
  });
});

describe("labels", () => {
  it("describes days of stock left in words", () => {
    expect([coverLabel(0, null), coverLabel(4, null), coverLabel(4, 0.6), coverLabel(4, 1.2), coverLabel(9, 8.6)]).toEqual([
      "Out of stock",
      "No sales in 14 days",
      "less than a day",
      "about 1 day",
      "about 9 days",
    ]);
  });

  it("flags the ship-by date by how urgent it is", () => {
    expect(shipByLabel("2026-12-10", "2026-12-11")).toEqual({ text: "Overdue", tone: "danger" });
    expect(shipByLabel("2026-12-11", "2026-12-11")).toEqual({ text: "Ship today", tone: "mark" });
    expect(shipByLabel("2026-12-12", "2026-12-11")).toEqual({ text: "Sat, Dec 12", tone: "plain" });
  });

  it("writes US dollars from cents", () => {
    expect(formatMoney(123450)).toBe("$1,234.50");
  });

  it("rounds to whole dollars for headline figures", () => {
    expect(formatDollars(496_049)).toBe("$4,960");
    expect(formatDollars(496_050)).toBe("$4,961");
    expect(formatDollars(0)).toBe("$0");
  });

  it("describes a change in plain words, including no change and nothing to compare", () => {
    expect(changeLabel(15, "last week")).toBe("Up 15% on last week");
    expect(changeLabel(-4, "the previous 7 days")).toBe("Down 4% on the previous 7 days");
    expect(changeLabel(0, "last week")).toBe("Unchanged from last week");
    expect(changeLabel(null, "last week")).toBe("Nothing to compare with last week");
  });
});
