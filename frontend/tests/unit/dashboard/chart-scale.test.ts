import { describe, expect, it } from "vitest";
import { niceCeiling, ticks } from "@/features/dashboard/charts/scale";

describe("chart scale", () => {
  it("rounds the largest value up to a nice number", () => {
    expect([niceCeiling(0), niceCeiling(7), niceCeiling(1234), niceCeiling(100)]).toEqual([1, 8, 1500, 100]);
  });

  it("keeps whole powers of ten, works below 1 and never gives less than 1 for nothing", () => {
    expect([niceCeiling(1000), niceCeiling(1001), niceCeiling(9999), niceCeiling(2400), niceCeiling(55_000)]).toEqual([
      1000, 1500, 10_000, 2500, 60_000,
    ]);
    expect([niceCeiling(0.3), niceCeiling(0.07)]).toEqual([0.3, 0.08]);
    expect(niceCeiling(-5)).toBe(1);
  });

  it("puts ticks at zero, halfway and the top", () => {
    expect(ticks(1500)).toEqual([0, 750, 1500]);
    expect(ticks(1)).toEqual([0, 0.5, 1]);
  });
});
