// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/random";
import { zonedClock } from "@/lib/zoned-clock";

const newYork = zonedClock("America/New_York");

describe("a zoned clock", () => {
  it("finds the instant a wall-clock time happens, on both clock-change days", () => {
    expect(newYork.at("2026-03-08", 0).toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(newYork.at("2026-11-01", 0).toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(newYork.at("2026-12-15", 14.5 * 3_600_000).toISOString()).toBe("2026-12-15T19:30:00.000Z");
  });

  it("dates an instant by the zone's calendar", () => {
    expect(newYork.dateOf(new Date("2026-12-11T03:30:00Z"))).toBe("2026-12-10");
    expect(newYork.dateOf(new Date("2026-12-11T05:00:00Z"))).toBe("2026-12-11");
  });

  it("reads the wall clock as if it were UTC", () => {
    expect(new Date(newYork.wallClockMs(new Date("2026-12-15T19:30:00Z"))).toISOString()).toBe(
      "2026-12-15T14:30:00.000Z",
    );
  });
});

describe("the seeded random stream", () => {
  it("gives the same numbers for the same seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
