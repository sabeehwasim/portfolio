import { describe, expect, it } from "vitest";
import { formatDate, formatMoney, formatSize } from "@/features/invoices/format";

describe("formatMoney", () => {
  it.each([
    ["1467.14", "USD", "$1,467.14"],
    ["7142.00", "EUR", "€7,142.00"],
    ["-21.60", "USD", "-$21.60"],
    ["90.00", "GBP", "£90.00"],
    ["5.00", null, "5.00"],
    ["0.3825", "USD", "$0.3825"],
    [null, "USD", "—"],
  ])("(%s, %s) → %s", (amount, currency, expected) => {
    expect(formatMoney(amount, currency)).toBe(expected);
  });
});

describe("formatDate", () => {
  it("writes a date the British way, as the invoice's own day", () => {
    expect(formatDate("2026-12-01")).toBe("1 Dec 2026");
    expect(formatDate(null)).toBe("—");
  });
});

describe("formatSize", () => {
  it.each([
    [5_452_595, "5.2 MB"],
    [839_680, "820 KB"],
    [4 * 1024 * 1024 + 1, "4.1 MB"],
  ])("%i bytes → %s", (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected);
  });
});
