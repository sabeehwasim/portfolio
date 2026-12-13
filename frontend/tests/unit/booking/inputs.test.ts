// @vitest-environment node
import { describe, expect, it } from "vitest";
import { closureInput, customerInput, refInput, startInput, whoInput } from "@/features/booking/inputs";

describe("booking inputs", () => {
  const customer = (fields: Record<string, unknown>) =>
    customerInput.safeParse({ name: "Ada Ashby", email: "ada@example.com", phone: "", note: "", ...fields });

  it("takes a name of 2 to 60 characters, trimmed", () => {
    expect(customer({ name: " A " }).success).toBe(false);
    expect(customer({ name: "x".repeat(61) }).success).toBe(false);
    expect(customer({ name: "  Al  " }).data?.name).toBe("Al");
  });

  it("needs a valid email and keeps a phone and note within their lengths, empty ones as null", () => {
    expect(customer({ email: "not-an-email" }).success).toBe(false);
    expect(customer({ phone: "1".repeat(31) }).success).toBe(false);
    expect(customer({ note: "x".repeat(301) }).success).toBe(false);
    expect(customer({}).data).toEqual({ name: "Ada Ashby", email: "ada@example.com", phone: null, note: null });
    expect(customer({ note: "x".repeat(300) }).success).toBe(true);
  });

  it("names the problem in words a visitor can act on", () => {
    expect(customer({ email: "nope" }).error?.issues[0].message).toBe("Enter a valid email address.");
    expect(customer({ name: "" }).error?.issues[0].message).toBe("Enter your name (2 to 60 characters).");
  });

  it("takes a closure only on a date that exists", () => {
    expect(closureInput.safeParse({ date: "2027-02-28", reason: "" }).success).toBe(true);
    for (const date of ["2027-02-30", "2026-12-32", "2026-13-01", "28/02/2027"]) {
      const result = closureInput.safeParse({ date, reason: "" });
      expect(result.success, date).toBe(false);
      if (!result.success) expect(result.error.issues[0].message).toBe("Choose a date.");
    }
  });

  it("takes a start on the quarter hour only", () => {
    expect(startInput.safeParse("2026-12-16T19:30:00.000Z").success).toBe(true);
    expect(startInput.safeParse("2026-12-16T19:37:00.000Z").success).toBe(false);
    expect(startInput.safeParse("2026-12-16T19:30:01.000Z").success).toBe(false);
    expect(startInput.safeParse("tomorrow").success).toBe(false);
  });

  it("takes anyone or a stylist's id, and a reference without look-alikes", () => {
    expect(whoInput.parse("any")).toBe("any");
    expect(whoInput.parse("3")).toBe(3);
    expect(whoInput.safeParse("0").success).toBe(false);
    expect(whoInput.safeParse("abc").success).toBe(false);
    expect(refInput.safeParse("K7QM4X").success).toBe(true);
    expect(refInput.safeParse("K7QM0X").success).toBe(false);
    expect(refInput.safeParse("k7qm4x").success).toBe(false);
  });
});
