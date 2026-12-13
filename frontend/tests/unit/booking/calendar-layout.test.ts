import { describe, expect, it } from "vitest";
import { blockPosition, calendarDate, statusOf, weekOf } from "@/features/booking/calendar-layout";

const h = (hours: number) => hours * 60;
const ROWS = { starts: h(9), ends: h(18) };

describe("where a block sits on the calendar", () => {
  it("counts quarter hours from the first row", () => {
    // 10:30 to 11:15 AM in New York, in December (UTC-5).
    expect(blockPosition(ROWS, new Date("2026-12-16T15:30:00Z"), new Date("2026-12-16T16:15:00Z"), "2026-12-16")).toEqual({
      top: 6,
      height: 3,
    });
  });

  it("uses the studio's clock on the day the clocks go forward", () => {
    // March 14, 2027: 10:00 AM New York is 14:00 UTC (UTC-4 from 2 AM).
    expect(blockPosition(ROWS, new Date("2027-03-14T14:00:00Z"), new Date("2027-03-14T15:00:00Z"), "2027-03-14")).toEqual({
      top: 4,
      height: 4,
    });
  });

  it("stops a block at midnight", () => {
    const rows = { starts: h(21), ends: h(24) };
    expect(blockPosition(rows, new Date("2026-12-17T04:00:00Z"), new Date("2026-12-17T06:00:00Z"), "2026-12-16")).toEqual({
      top: 8,
      height: 4,
    });
  });
});

describe("an appointment's status", () => {
  const at = (starts: string, ends: string, status: "booked" | "done" | "no_show" | "cancelled" = "booked") => ({
    startsAt: new Date(starts),
    endsAt: new Date(ends),
    status,
  });
  const NOW = new Date("2026-12-15T17:00:00Z");

  it("is worked out from the clock while it's booked", () => {
    expect(statusOf(at("2026-12-15T18:00:00Z", "2026-12-15T19:00:00Z"), NOW)).toBe("booked");
    expect(statusOf(at("2026-12-15T16:30:00Z", "2026-12-15T17:30:00Z"), NOW)).toBe("in_progress");
    expect(statusOf(at("2026-12-15T17:00:00Z", "2026-12-15T17:30:00Z"), NOW)).toBe("in_progress");
    expect(statusOf(at("2026-12-15T16:00:00Z", "2026-12-15T17:00:00Z"), NOW)).toBe("not_marked");
  });

  it("keeps what staff marked", () => {
    expect(statusOf(at("2026-12-15T16:00:00Z", "2026-12-15T17:00:00Z", "done"), NOW)).toBe("done");
    expect(statusOf(at("2026-12-15T16:00:00Z", "2026-12-15T17:00:00Z", "no_show"), NOW)).toBe("no_show");
    expect(statusOf(at("2026-12-15T18:00:00Z", "2026-12-15T19:00:00Z", "cancelled"), NOW)).toBe("cancelled");
  });
});

describe("the calendar's date", () => {
  it("takes a date up to 60 days either side of today, and today otherwise", () => {
    expect(calendarDate(undefined, "2026-12-15")).toBe("2026-12-15");
    expect(calendarDate("2026-12-20", "2026-12-15")).toBe("2026-12-20");
    expect(calendarDate("next week", "2026-12-15")).toBe("2026-12-15");
    expect(calendarDate("2026-02-30", "2026-12-15")).toBe("2026-12-15");
    expect(calendarDate("2027-06-01", "2026-12-15")).toBe("2027-02-13");
    expect(calendarDate("2026-01-01", "2026-12-15")).toBe("2026-10-16");
  });

  it("shows the Monday-to-Sunday week around it", () => {
    expect(weekOf("2026-12-17")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });
});
