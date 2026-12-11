// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bulkStatusInput, productNumberInput, restockInput, statusInput } from "@/features/dashboard/inputs";

const UNITS_MESSAGE = "Enter a whole number of units from 1 to 10,000.";

describe("action inputs", () => {
  it("reads a restock from form strings", () => {
    expect(restockInput.parse({ productId: "3", units: "12" })).toEqual({ productId: 3, units: 12 });
  });

  it("explains a bad number of units in plain words", () => {
    for (const units of ["0", "-4", "2.5", "10001", "abc", ""]) {
      expect(restockInput.safeParse({ productId: "3", units }).error?.issues[0].message).toBe(UNITS_MESSAGE);
    }
  });

  it("refuses ids the database could never hold", () => {
    expect(restockInput.safeParse({ productId: "0", units: "5" }).success).toBe(false);
    expect(restockInput.safeParse({ productId: "3000000000", units: "5" }).success).toBe(false);
    expect(statusInput.safeParse({ orderId: "3000000000", status: "packed" }).success).toBe(false);
  });

  it("accepts only the five statuses", () => {
    expect(statusInput.parse({ orderId: "5", status: "packed" })).toEqual({ orderId: 5, status: "packed" });
    expect(statusInput.safeParse({ orderId: "5", status: "lost" }).success).toBe(false);
  });

  it("changes 1 to 100 selected orders to packed or shipped", () => {
    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
    expect(bulkStatusInput.parse({ orderIds: ["4", "9"], status: "packed" })).toEqual({ orderIds: [4, 9], status: "packed" });
    expect(bulkStatusInput.safeParse({ orderIds: range(1, 100), status: "shipped" }).success).toBe(true);
    expect(bulkStatusInput.safeParse({ orderIds: range(1, 101), status: "shipped" }).error?.issues[0].message).toBe(
      "Select at most 100 orders at a time.",
    );
    expect(bulkStatusInput.safeParse({ orderIds: [], status: "shipped" }).error?.issues[0].message).toBe(
      "Select at least one order.",
    );
    expect(bulkStatusInput.safeParse({ orderIds: ["4"], status: "delivered" }).success).toBe(false);
  });

  it("takes a whole number from 0 to 100,000 for an inline stock or reorder point edit", () => {
    const message = "Enter a whole number from 0 to 100,000.";
    expect(productNumberInput.parse({ productId: "4", field: "stock", value: "40" })).toEqual({
      productId: 4,
      field: "stock",
      value: 40,
    });
    expect(productNumberInput.parse({ productId: "4", field: "reorderPoint", value: "0" })).toMatchObject({ value: 0 });
    expect(productNumberInput.parse({ productId: "4", field: "stock", value: "100000" })).toMatchObject({ value: 100_000 });
    for (const value of ["", "  ", "-1", "100001", "1.5", "abc", null]) {
      expect(productNumberInput.safeParse({ productId: "4", field: "stock", value }).error?.issues[0].message).toBe(message);
    }
    expect(productNumberInput.safeParse({ productId: "4", field: "priceCents", value: "1" }).success).toBe(false);
  });
});

