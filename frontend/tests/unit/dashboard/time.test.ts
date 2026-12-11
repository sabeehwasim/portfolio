// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatLongDate,
  formatMonthDay,
  formatPlaced,
  formatShortDay,
  formatWeekdayDay,
  sameTimeDaysAgo,
  startOfStoreDay,
  storeDate,
  weekStart,
} from "@/features/dashboard/time";

describe("the store calendar", () => {
  it("dates an instant by New York's calendar, not UTC's", () => {
    expect(storeDate(new Date("2026-12-11T03:30:00Z"))).toBe("2026-12-10"); // 10:30 PM in New York
    expect(storeDate(new Date("2026-12-11T05:00:00Z"))).toBe("2026-12-11");
  });

  it("starts each store day at New York midnight on both clock-change days", () => {
    expect(startOfStoreDay("2026-03-08").toISOString()).toBe("2026-03-08T05:00:00.000Z"); // clocks go forward at 2 AM
    expect(startOfStoreDay("2026-03-09").toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(startOfStoreDay("2026-11-01").toISOString()).toBe("2026-11-01T04:00:00.000Z"); // clocks go back at 2 AM
    expect(startOfStoreDay("2026-11-02").toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });

  it("starts weeks on Monday, so a Sunday belongs to the week before it", () => {
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });

  it("counts calendar days across a month end", () => {
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(daysBetween("2026-12-08", "2026-12-11")).toBe(3);
  });

  it("goes back whole days to the same wall-clock time when the clocks changed in between", () => {
    // 10 AM on March 10 (daylight time) to 10 AM on March 3 (standard time): 7 days plus an hour.
    expect(sameTimeDaysAgo(new Date("2026-03-10T14:00:00Z"), 7).toISOString()).toBe("2026-03-03T15:00:00.000Z");
  });
});

describe("store date formatting", () => {
  it("writes a date the way the screens show it", () => {
    expect(formatLongDate("2026-12-11")).toBe("Friday, December 11");
    expect(formatShortDay("2026-12-12")).toBe("Sat, Dec 12");
    expect(formatMonthDay("2026-12-05")).toBe("Dec 5");
    expect(formatWeekdayDay("2026-12-05")).toBe("Sat 5");
  });

  it("says Today or Yesterday by New York's calendar, then falls back to the date", () => {
    const now = new Date("2026-12-11T20:00:00Z"); // 3 PM in New York
    expect(formatPlaced(new Date("2026-12-11T19:14:00Z"), now)).toBe("Today, 2:14 PM");
    // Same UTC day as `now`, but the evening before in New York.
    expect(formatPlaced(new Date("2026-12-11T03:30:00Z"), now)).toBe("Yesterday, 10:30 PM");
    expect(formatPlaced(new Date("2026-12-03T21:40:00Z"), now)).toBe("Dec 3, 4:40 PM");
  });
});
