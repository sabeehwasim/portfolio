// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { cancelAppointment } from "@/features/booking/mutations";
import { calendarDay, weekCounts } from "@/features/booking/queries/calendar";
import { loadSchedule } from "@/features/booking/queries/schedule";
import { createSandbox } from "@/features/booking/sandbox";
import { addClosure, saveOpeningHours } from "@/features/booking/settings";
import { addDays, studioDate, studioMinutes } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z"); // Tuesday, 12:00 in New York
const TODAY = studioDate(NOW);
const WEDNESDAY = addDays(TODAY, 1);
const h = (hours: number) => hours * 60;
const STUDIO_WEEK = [
  { starts: h(9), ends: h(18) },
  { starts: h(9), ends: h(18) },
  { starts: h(9), ends: h(18) },
  { starts: h(9), ends: h(20) },
  { starts: h(9), ends: h(20) },
  { starts: h(9), ends: h(17) },
  { starts: h(10), ends: h(16) },
];

describe("the staff calendar's day", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  it("has a column for each stylist working that day, and lists who is off", async () => {
    const day = await calendarDay(db, copy, WEDNESDAY);
    expect(day.closed).toBeNull();
    // Sam doesn't work Wednesdays and has no appointments then.
    expect(day.columns.map((c) => c.staff.name)).toEqual(["Maya Okafor", "Leo Brandt", "Priya Nair"]);
    expect(day.offToday).toEqual(["Sam Ruiz"]);
    expect(day.columns.find((c) => c.staff.id === 2)?.shift).toEqual({ starts: h(11), ends: h(18) });
    expect(day.rows).toEqual({ starts: h(9), ends: h(18) });
    const appointments = day.columns.flatMap((c) => c.appointments);
    expect(appointments.length).toBeGreaterThan(0);
    expect(appointments.every((a) => a.status !== "cancelled")).toBe(true);
    for (const column of day.columns) {
      expect(column.appointments.every((a) => a.staffId === column.staff.id)).toBe(true);
      const starts = column.appointments.map((a) => a.startsAt.getTime());
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
    }
  });

  it("keeps a column for a stylist off that day only while they have appointments", async () => {
    await addClosure(db, copy, { date: WEDNESDAY, staffId: 1, reason: "" }, NOW);
    let day = await calendarDay(db, copy, WEDNESDAY);
    const maya = day.columns.find((c) => c.staff.id === 1);
    expect(maya?.shift).toBeNull();
    expect(maya?.appointments.length).toBeGreaterThan(0);
    expect(day.offToday).toEqual(["Sam Ruiz"]);
    for (const a of maya?.appointments ?? []) await cancelAppointment(db, copy, a.ref, "studio", NOW);
    day = await calendarDay(db, copy, WEDNESDAY);
    expect(day.columns.map((c) => c.staff.id)).not.toContain(1);
    expect(day.offToday).toEqual(["Maya Okafor", "Sam Ruiz"]);
    expect(day.cancelled.map((a) => a.ref)).toEqual(expect.arrayContaining(maya?.appointments.map((a) => a.ref) ?? []));
    expect(day.cancelled[0]).toHaveProperty("staffName");
  });

  it("widens its rows to whole hours around appointments left outside shorter hours", async () => {
    const before = (await calendarDay(db, copy, WEDNESDAY)).columns.flatMap((c) => c.appointments);
    const week = [...STUDIO_WEEK];
    week[2] = { starts: h(12) + 15, ends: h(13) };
    await saveOpeningHours(db, copy, week);
    const day = await calendarDay(db, copy, WEDNESDAY);
    expect(day.columns.flatMap((c) => c.appointments)).toHaveLength(before.length);
    const first = Math.min(...before.map((a) => studioMinutes(a.startsAt)));
    const last = Math.max(...before.map((a) => studioMinutes(a.endsAt)));
    expect(day.rows).toEqual({
      starts: Math.min(h(12), Math.floor(first / 60) * 60),
      ends: Math.max(h(13), Math.ceil(last / 60) * 60),
    });
    expect(day.rows.starts % 60).toBe(0);
  });

  it("says a closed day is closed and still shows its appointments", async () => {
    const thursday = addDays(TODAY, 2);
    const before = (await loadSchedule(db, copy, thursday, thursday)).appointments.length;
    await addClosure(db, copy, { date: thursday, staffId: null, reason: "Burst pipe" }, NOW);
    const day = await calendarDay(db, copy, thursday);
    expect(day.closed).toEqual({ reason: "Burst pipe" });
    expect(day.columns.flatMap((c) => c.appointments)).toHaveLength(before);
    expect(day.columns.every((c) => c.shift === null)).toBe(true);
    expect(day.offToday).toEqual([]);
    expect(day.rows).toEqual({ starts: h(9), ends: h(20) });
  });

  it("says a weekday the studio no longer opens is closed", async () => {
    const week = [...STUDIO_WEEK] as ((typeof STUDIO_WEEK)[number] | null)[];
    week[2] = null;
    await saveOpeningHours(db, copy, week);
    const day = await calendarDay(db, copy, WEDNESDAY);
    expect(day.closed).toEqual({ reason: "" });
    expect(day.columns.length).toBeGreaterThan(0);
    expect(day.rows.starts % 60).toBe(0);
  });

  it("counts each day's appointments that aren't cancelled", async () => {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i));
    const counts = await weekCounts(db, copy, dates);
    const schedule = await loadSchedule(db, copy, dates[0], dates[6]);
    expect(counts).toEqual(
      dates.map((date) => ({
        date,
        count: schedule.appointments.filter((a) => studioDate(a.startsAt) === date).length,
      })),
    );
    expect(counts.every((c) => c.count > 0)).toBe(true);
  });

  it.each([
    ["the clocks go forward", new Date("2027-03-12T17:00:00Z"), "2027-03-14"],
    ["the clocks go back", new Date("2026-10-30T16:00:00Z"), "2026-11-01"],
  ])("shows the right day's appointments and counts on the day %s", async (_name, now, date) => {
    const clockCopy = await createSandbox(db, now);
    const dates = [addDays(date, -1), date, addDays(date, 1)];
    // The schedule holds the appointments that aren't cancelled.
    const schedule = await loadSchedule(db, clockCopy, dates[0], dates[2]);
    const onDay = (d: string) => schedule.appointments.filter((a) => studioDate(a.startsAt) === d);
    expect(onDay(date).length).toBeGreaterThan(0);

    const day = await calendarDay(db, clockCopy, date);
    const shown = day.columns.flatMap((c) => c.appointments);
    expect([...shown, ...day.cancelled].every((a) => studioDate(a.startsAt) === date)).toBe(true);
    expect(shown.length).toBe(onDay(date).length);
    // Both are Sundays, open 10 AM to 4 PM, and every appointment sits inside those hours on the wall clock.
    expect(day.rows).toEqual({ starts: h(10), ends: h(16) });
    for (const a of shown) {
      expect(studioMinutes(a.startsAt)).toBeGreaterThanOrEqual(h(10));
      expect(studioMinutes(a.endsAt)).toBeLessThanOrEqual(h(16));
    }

    expect(await weekCounts(db, clockCopy, dates)).toEqual(
      dates.map((d) => ({ date: d, count: onDay(d).length })),
    );
  });
});
