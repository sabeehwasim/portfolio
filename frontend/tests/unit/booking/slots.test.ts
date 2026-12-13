// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  customerWindow,
  dayStates,
  firstOpenDate,
  freeTimes,
  isFreeFor,
  type Schedule,
  staffPreference,
  staffWindow,
  type Window,
} from "@/features/booking/slots";
import { atStudioTime } from "@/features/booking/time";

const MONDAY = "2026-12-14";
const CUT = { id: 7, durationMinutes: 60 };
const LONG = { id: 8, durationMinutes: 150 };
const h = (hours: number) => hours * 60;
const week = (span: { starts: number; ends: number } | null) => [span, span, span, span, span, span, span];

function schedule(extra: Partial<Schedule> = {}): Schedule {
  return {
    openingHours: week({ starts: h(9), ends: h(18) }),
    staff: [
      { id: 1, active: true, serviceIds: [7, 8], hours: week({ starts: h(9), ends: h(17) }) },
      { id: 2, active: true, serviceIds: [7], hours: week({ starts: h(12), ends: h(18) }) },
    ],
    closures: [],
    appointments: [],
    ...extra,
  };
}

const WINDOW: Window = { earliest: atStudioTime(MONDAY, 0), firstDate: MONDAY, lastDate: "2026-12-20" };
const at = (date: string, hours: number) => atStudioTime(date, h(hours));
const booked = (id: number, staffId: number, from: number, to: number, status = "booked" as const) => ({
  id, staffId, startsAt: at(MONDAY, from), endsAt: at(MONDAY, to), status,
});
const starts = (times: { startsAt: Date }[]) => times.map((t) => t.startsAt.toISOString());

describe("free times", () => {
  it("offers quarter-hour starts that fit the stylist's hours and the studio's", () => {
    const times = freeTimes(schedule(), CUT, MONDAY, 1, WINDOW);
    expect(times).toHaveLength(29);
    expect(times[0].startsAt.toISOString()).toBe(at(MONDAY, 9).toISOString());
    expect(times.at(-1)?.startsAt.toISOString()).toBe(at(MONDAY, 16).toISOString());
    expect(times.every((t) => t.staffIds.join() === "1")).toBe(true);
  });

  it("keeps a stylist's shift inside the studio's hours", () => {
    const s = schedule({ openingHours: week({ starts: h(10), ends: h(15) }) });
    const times = freeTimes(s, CUT, MONDAY, 1, WINDOW);
    expect(times[0].startsAt.toISOString()).toBe(at(MONDAY, 10).toISOString());
    expect(times.at(-1)?.startsAt.toISOString()).toBe(at(MONDAY, 14).toISOString());
  });

  it("skips times that overlap a booked, done or no-show appointment but not a cancelled one", () => {
    for (const status of ["booked", "done", "no_show"] as const) {
      const s = schedule({ appointments: [{ ...booked(1, 1, 10, 11), status }] });
      const times = starts(freeTimes(s, CUT, MONDAY, 1, WINDOW));
      expect(times).toContain(at(MONDAY, 9).toISOString());
      expect(times).not.toContain(at(MONDAY, 9.25).toISOString());
      expect(times).not.toContain(at(MONDAY, 10.75).toISOString());
      expect(times).toContain(at(MONDAY, 11).toISOString());
    }
    const cancelled = schedule({ appointments: [{ ...booked(1, 1, 10, 11), status: "cancelled" }] });
    expect(starts(freeTimes(cancelled, CUT, MONDAY, 1, WINDOW))).toContain(at(MONDAY, 10).toISOString());
  });

  it("ignores the appointment being moved", () => {
    const s = schedule({ appointments: [booked(5, 1, 10, 11)] });
    expect(starts(freeTimes(s, CUT, MONDAY, 1, WINDOW, 5))).toContain(at(MONDAY, 10).toISOString());
  });

  it("starts no earlier than the window", () => {
    const window = { ...WINDOW, earliest: new Date(at(MONDAY, 10).getTime() + 7 * 60_000) };
    expect(freeTimes(schedule(), CUT, MONDAY, 1, window)[0].startsAt.toISOString()).toBe(at(MONDAY, 10.25).toISOString());
  });

  it("offers nothing before the first date or after the last", () => {
    expect(freeTimes(schedule(), CUT, "2026-12-13", 1, WINDOW)).toEqual([]);
    expect(freeTimes(schedule(), CUT, "2026-12-21", 1, WINDOW)).toEqual([]);
  });

  it("needs the whole length of a long service free", () => {
    const s = schedule({ appointments: [booked(1, 1, 12, 13)] });
    const times = starts(freeTimes(s, LONG, MONDAY, 1, WINDOW));
    expect(times).toContain(at(MONDAY, 9.5).toISOString()); // 9:30 to 12:00
    expect(times).not.toContain(at(MONDAY, 9.75).toISOString());
    expect(times).toContain(at(MONDAY, 13).toISOString());
    expect(times.at(-1)).toBe(at(MONDAY, 14.5).toISOString()); // ends at 5 PM with the shift
  });

  it("never offers a stylist who is inactive or doesn't do the service", () => {
    const s = schedule();
    s.staff[1] = { ...s.staff[1], active: false };
    expect(freeTimes(s, CUT, MONDAY, 2, WINDOW)).toEqual([]);
    expect(freeTimes(schedule(), LONG, MONDAY, 2, WINDOW)).toEqual([]);
    expect(freeTimes(s, CUT, MONDAY, "any", WINDOW).every((t) => !t.staffIds.includes(2))).toBe(true);
  });

  it("offers nothing on a studio closure, a closed weekday or a stylist's day off", () => {
    expect(freeTimes(schedule({ closures: [{ date: MONDAY, staffId: null }] }), CUT, MONDAY, "any", WINDOW)).toEqual([]);
    const closedMondays = schedule({ openingHours: [null, ...week({ starts: h(9), ends: h(18) }).slice(1)] });
    expect(freeTimes(closedMondays, CUT, MONDAY, "any", WINDOW)).toEqual([]);
    const off = schedule({ closures: [{ date: MONDAY, staffId: 1 }] });
    expect(freeTimes(off, CUT, MONDAY, 1, WINDOW)).toEqual([]);
    expect(freeTimes(off, CUT, MONDAY, "any", WINDOW).every((t) => t.staffIds.join() === "2")).toBe(true);
  });

  it("with anyone, offers a time when either stylist is free, the one with fewer appointments that day first", () => {
    const s = schedule({ appointments: [booked(1, 2, 16, 17), booked(2, 2, 17, 18), booked(3, 1, 9, 10)] });
    const times = freeTimes(s, CUT, MONDAY, "any", WINDOW);
    const noon = times.find((t) => t.startsAt.getTime() === at(MONDAY, 12).getTime());
    expect(noon?.staffIds).toEqual([1, 2]);
    const nine = times.find((t) => t.startsAt.getTime() === at(MONDAY, 9).getTime());
    expect(nine).toBeUndefined();
    const four = times.find((t) => t.startsAt.getTime() === at(MONDAY, 16).getTime());
    expect(four?.staffIds).toEqual([1]);
  });

  it("with anyone, leaves the appointment being moved out of its stylist's count", () => {
    // Stylist 1 has two appointments, one of them the one being moved; stylist 2 has one. Moving it, they are equal.
    const s = schedule({ appointments: [booked(1, 1, 9, 10), booked(2, 1, 10, 11), booked(3, 2, 17, 18)] });
    const times = freeTimes(s, CUT, MONDAY, "any", WINDOW, 2);
    const noon = times.find((t) => t.startsAt.getTime() === at(MONDAY, 12).getTime());
    expect(noon?.staffIds).toEqual([1, 2]);
  });

  it("puts the lower id first on a tie", () => {
    expect(staffPreference(schedule(), MONDAY, [2, 1])).toEqual([1, 2]);
  });

  it("is right on the days the clocks change", () => {
    const sundays = schedule({ openingHours: week({ starts: h(10), ends: h(16) }) });
    const window = (date: string): Window => ({ earliest: atStudioTime(date, 0), firstDate: date, lastDate: date });
    expect(freeTimes(sundays, CUT, "2027-03-14", 1, window("2027-03-14"))[0].startsAt.toISOString()).toBe(
      "2027-03-14T14:00:00.000Z",
    );
    expect(freeTimes(sundays, CUT, "2026-11-01", 1, window("2026-11-01"))[0].startsAt.toISOString()).toBe(
      "2026-11-01T15:00:00.000Z",
    );
  });

  it("checks one time for one stylist", () => {
    const s = schedule({ appointments: [booked(1, 1, 10, 11)] });
    expect(isFreeFor(s, CUT, at(MONDAY, 11), 1, WINDOW)).toBe(true);
    expect(isFreeFor(s, CUT, at(MONDAY, 10.5), 1, WINDOW)).toBe(false);
    expect(isFreeFor(s, CUT, new Date(at(MONDAY, 11).getTime() + 7 * 60_000), 1, WINDOW)).toBe(false);
    expect(isFreeFor(s, CUT, at(MONDAY, 10), 1, WINDOW, 1)).toBe(true);
  });
});

describe("days", () => {
  it("says whether each day is open, full, closed, off or outside the window", () => {
    const s = schedule({
      closures: [{ date: "2026-12-15", staffId: null }, { date: "2026-12-16", staffId: 1 }],
      appointments: [{ id: 1, staffId: 1, startsAt: at("2026-12-17", 9), endsAt: at("2026-12-17", 17), status: "booked" }],
    });
    const days = dayStates(s, CUT, ["2026-12-13", MONDAY, "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-21"], 1, WINDOW);
    expect(days.map((d) => d.state)).toEqual(["outside", "open", "closed", "off", "full", "outside"]);
    expect(days[1].free).toBe(29);
  });

  it("finds the first day with a free time, or none", () => {
    const s = schedule({
      closures: [{ date: MONDAY, staffId: null }],
      appointments: [{ id: 1, staffId: 1, startsAt: at("2026-12-15", 9), endsAt: at("2026-12-15", 17), status: "booked" }],
    });
    expect(firstOpenDate(s, CUT, 1, WINDOW, MONDAY)).toBe("2026-12-16");
    const allClosed = schedule({ openingHours: week(null) });
    expect(firstOpenDate(allClosed, CUT, "any", WINDOW, MONDAY)).toBeNull();
  });
});

describe("booking windows", () => {
  it("gives customers 2 hours' notice and 28 days ahead", () => {
    const window = customerWindow(new Date("2026-12-15T19:07:00Z"));
    expect(window.earliest.toISOString()).toBe("2026-12-15T21:07:00.000Z");
    expect(window.firstDate).toBe("2026-12-15");
    expect(window.lastDate).toBe("2027-01-12");
  });

  it("lets staff use any time from now to 60 days ahead", () => {
    const window = staffWindow(new Date("2026-12-15T19:07:00Z"));
    expect(window.earliest.toISOString()).toBe("2026-12-15T19:07:00.000Z");
    expect(window.lastDate).toBe("2027-02-13");
  });
});
