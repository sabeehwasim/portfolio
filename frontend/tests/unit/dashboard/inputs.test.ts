// @vitest-environment node
import { describe, expect, it } from "vitest";
import { restockInput, statusInput } from "@/features/dashboard/inputs";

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
});
