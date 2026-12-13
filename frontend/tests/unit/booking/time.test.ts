// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  addDays,
  atStudioTime,
  daysBetween,
  formatClock,
  formatDuration,
  formatLongDate,
  formatShortDay,
  formatTime,
  formatTimeRange,
  roundUpToQuarter,
  studioDate,
  studioMinutes,
  weekdayName,
  weekdayOf,
} from "@/features/booking/time";

describe("the studio clock", () => {
  it("finds 9 AM on the days the clocks change", () => {
    expect(atStudioTime("2027-03-14", 9 * 60).toISOString()).toBe("2027-03-14T13:00:00.000Z");
    expect(atStudioTime("2026-11-01", 9 * 60).toISOString()).toBe("2026-11-01T14:00:00.000Z");
    expect(atStudioTime("2026-12-15", 14 * 60 + 30).toISOString()).toBe("2026-12-15T19:30:00.000Z");
  });

  it("reads the studio's date and minutes after midnight", () => {
    expect(studioDate(new Date("2026-12-16T03:30:00Z"))).toBe("2026-12-15");
    expect(studioMinutes(new Date("2026-12-15T19:30:00Z"))).toBe(870);
    expect(studioMinutes(new Date("2026-12-15T05:00:00Z"))).toBe(0);
  });

  it("numbers weekdays from Monday", () => {
    expect(weekdayOf("2026-12-14")).toBe(0);
    expect(weekdayOf("2026-12-13")).toBe(6);
    expect(weekdayName(0)).toBe("Monday");
    expect(weekdayName(6)).toBe("Sunday");
  });

  it("counts days across a month and a clock change", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-13", 2)).toBe("2027-03-15");
    expect(daysBetween("2026-12-15", "2027-01-12")).toBe(28);
  });

  it("rounds up to the next quarter hour, leaving one that is already on it", () => {
    expect(roundUpToQuarter(new Date("2026-12-15T19:07:30Z")).toISOString()).toBe("2026-12-15T19:15:00.000Z");
    expect(roundUpToQuarter(new Date("2026-12-15T19:15:00Z")).toISOString()).toBe("2026-12-15T19:15:00.000Z");
  });
});

describe("studio times in words", () => {
  it("writes dates long and short", () => {
    expect(formatLongDate("2026-12-15")).toBe("Tuesday, December 15");
    expect(formatShortDay("2026-12-15")).toBe("Tue, Dec 15");
  });

  it("writes times on the 12-hour clock in the studio's zone", () => {
    expect(formatTime(new Date("2026-12-15T19:30:00Z"))).toBe("2:30 PM");
    expect(formatClock(0)).toBe("12:00 AM");
    expect(formatClock(9 * 60)).toBe("9:00 AM");
    expect(formatClock(13 * 60 + 15)).toBe("1:15 PM");
  });

  it("writes a range with one AM or PM when both ends share it", () => {
    expect(formatTimeRange(new Date("2026-12-15T19:30:00Z"), new Date("2026-12-15T20:30:00Z"))).toBe("2:30 to 3:30 PM");
    expect(formatTimeRange(new Date("2026-12-15T16:30:00Z"), new Date("2026-12-15T17:30:00Z"))).toBe(
      "11:30 AM to 12:30 PM",
    );
  });

  it("writes durations in hours and minutes", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1 hr");
    expect(formatDuration(150)).toBe("2 hr 30 min");
  });
});
