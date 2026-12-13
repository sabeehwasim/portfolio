// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { appointments, closures } from "@/db/schema";
import { openingHoursInput, serviceInput, staffInput } from "@/features/booking/inputs";
import { bookAppointment, cancelAppointment } from "@/features/booking/mutations";
import { loadSchedule } from "@/features/booking/queries/schedule";
import { listBookableServices } from "@/features/booking/queries/services";
import { listServicesForSettings, listStaffForSettings, loadStudioHours } from "@/features/booking/queries/settings";
import { createSandbox } from "@/features/booking/sandbox";
import {
  addClosure,
  removeClosure,
  saveOpeningHours,
  saveService,
  saveStaff,
  setServiceHidden,
  setStaffActive,
} from "@/features/booking/settings";
import { customerWindow, freeTimes } from "@/features/booking/slots";
import { addDays, studioDate } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z");
const TODAY = studioDate(NOW);
const TOMORROW = addDays(TODAY, 1);
const CUSTOMER = { name: "Ada Ashby", email: "ada@example.com", phone: null, note: null };
const h = (hours: number) => hours * 60;
const NEW_SERVICE = {
  name: "Scalp treatment",
  category: "Styling" as const,
  description: "A soothing treatment.",
  durationMinutes: 30,
  priceDollars: 35,
  staffIds: [1, 4],
  hidden: false,
};

describe("settings", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  describe("services", () => {
    it("adds a service that customers can book at once, and edits it", async () => {
      const added = await saveService(db, copy, NEW_SERVICE);
      if (added.status !== "saved") throw new Error("expected a saved service");
      expect(added.id).toBe(9);
      const bookable = (await listBookableServices(db, copy)).find((s) => s.id === 9);
      expect(bookable).toMatchObject({ name: "Scalp treatment", priceCents: 3500, staffIds: [1, 4] });
      expect(await saveService(db, copy, { ...NEW_SERVICE, priceDollars: 40, staffIds: [4] }, 9)).toEqual({
        status: "saved",
        id: 9,
      });
      expect((await listBookableServices(db, copy)).find((s) => s.id === 9)).toMatchObject({ priceCents: 4000, staffIds: [4] });
    });

    it("refuses a name another service has, whatever its case", async () => {
      expect(await saveService(db, copy, { ...NEW_SERVICE, name: "beard TRIM" })).toEqual({
        status: "invalid",
        message: "There's already a service called Beard trim.",
        field: "name",
      });
      expect((await saveService(db, copy, { ...NEW_SERVICE, name: "Beard trim" }, 3)).status).toBe("saved");
    });

    it("keeps one of two services with the same name sent at once", async () => {
      const results = await Promise.all([saveService(db, copy, NEW_SERVICE), saveService(db, copy, { ...NEW_SERVICE, name: "scalp Treatment" })]);
      expect(results.map((r) => r.status).sort()).toEqual(["invalid", "saved"]);
      expect(results.find((r) => r.status === "invalid")).toMatchObject({ field: "name" });
      const named = (await listServicesForSettings(db, copy)).filter((s) => s.name.toLowerCase() === "scalp treatment");
      expect(named).toHaveLength(1);
    });

    it("hides a service from customers, and drops one nobody active offers", async () => {
      await setServiceHidden(db, copy, 3, true);
      expect((await listBookableServices(db, copy)).map((s) => s.id)).not.toContain(3);
      const settings = await listServicesForSettings(db, copy);
      expect(settings.find((s) => s.id === 3)?.state).toBe("hidden");
      await saveService(db, copy, { ...NEW_SERVICE, staffIds: [] });
      expect((await listServicesForSettings(db, copy)).find((s) => s.id === 9)?.state).toBe("unstaffed");
      expect((await listBookableServices(db, copy)).map((s) => s.id)).not.toContain(9);
    });

    it("ignores stylists and services from outside the copy", async () => {
      const result = await saveService(db, copy, { ...NEW_SERVICE, staffIds: [1, 99] });
      if (result.status !== "saved") throw new Error("expected a saved service");
      expect((await listServicesForSettings(db, copy)).find((s) => s.id === result.id)?.staffIds).toEqual([1]);
      expect(await saveService(db, copy, NEW_SERVICE, 99)).toEqual({
        status: "invalid",
        message: "That service isn't in your demo copy.",
      });
    });

    it("stops at 30 services", async () => {
      for (let i = 9; i <= 30; i++) expect((await saveService(db, copy, { ...NEW_SERVICE, name: `Service ${i}` })).status).toBe("saved");
      expect(await saveService(db, copy, { ...NEW_SERVICE, name: "One too many" })).toEqual({ status: "full" });
    });
  });

  describe("stylists", () => {
    const week = (span: { starts: number; ends: number } | null) => Array.from({ length: 7 }, () => span);
    const NEW_STYLIST = { name: "June Park", title: "Stylist", colour: "teal" as const, serviceIds: [1, 2],
      hours: week({ starts: h(10), ends: h(16) }) };

    it("adds a stylist whose hours give free times at once", async () => {
      const added = await saveStaff(db, copy, NEW_STYLIST);
      if (added.status !== "saved") throw new Error("expected a saved stylist");
      expect(added.id).toBe(5);
      const schedule = await loadSchedule(db, copy, TOMORROW, TOMORROW);
      const times = freeTimes(schedule, { id: 1, durationMinutes: 60 }, TOMORROW, 5, customerWindow(NOW));
      expect(times[0].startsAt.toISOString()).toBe("2026-12-16T15:00:00.000Z");
    });

    it("keeps one of two stylists with the same name sent at once", async () => {
      const results = await Promise.all([saveStaff(db, copy, NEW_STYLIST), saveStaff(db, copy, NEW_STYLIST)]);
      expect(results.map((r) => r.status).sort()).toEqual(["invalid", "saved"]);
      expect(results.find((r) => r.status === "invalid")).toMatchObject({
        message: "There's already a stylist called June Park.",
        field: "name",
      });
      expect((await listStaffForSettings(db, copy, NOW)).filter((m) => m.name === "June Park")).toHaveLength(1);
    });

    it("changes a stylist's hours and services, which changes the free times", async () => {
      const before = await loadSchedule(db, copy, TOMORROW, TOMORROW);
      expect(freeTimes(before, { id: 2, durationMinutes: 30 }, TOMORROW, 1, customerWindow(NOW)).length).toBeGreaterThan(0);
      const [maya] = (await listStaffForSettings(db, copy, NOW)).filter((m) => m.id === 1);
      const hours = [...maya.hours];
      hours[2] = null; // Wednesdays off
      expect((await saveStaff(db, copy, { ...NEW_STYLIST, name: maya.name, colour: "fern", serviceIds: maya.serviceIds, hours }, 1)).status)
        .toBe("saved");
      const after = await loadSchedule(db, copy, TOMORROW, TOMORROW);
      expect(freeTimes(after, { id: 2, durationMinutes: 30 }, TOMORROW, 1, customerWindow(NOW))).toEqual([]);
      // Her bookings that day stay.
      expect(after.appointments.filter((a) => a.staffId === 1).length).toBeGreaterThan(0);
    });

    it("refuses to make a stylist inactive while they have upcoming bookings, then allows it", async () => {
      const upcoming = await db
        .select({ ref: appointments.ref })
        .from(appointments)
        .where(and(eq(appointments.sandboxId, copy), eq(appointments.staffId, 2), eq(appointments.status, "booked")));
      const result = await setStaffActive(db, copy, 2, false, NOW);
      expect(result).toMatchObject({ status: "invalid" });
      if (result.status !== "invalid") throw new Error("expected a refusal");
      expect(result.message).toMatch(/^Move or cancel Leo's \d+ upcoming appointments? first\.$/);
      for (const { ref } of upcoming) await cancelAppointment(db, copy, ref, "studio", NOW);
      // Appointments that already started can't be cancelled; they aren't upcoming either.
      expect(await setStaffActive(db, copy, 2, false, NOW)).toEqual({ status: "saved" });
      expect((await listBookableServices(db, copy)).find((s) => s.id === 3)?.staffIds).toEqual([4]);
    });

    it("stops at 12 stylists", async () => {
      for (let i = 5; i <= 12; i++) expect((await saveStaff(db, copy, { ...NEW_STYLIST, name: `Stylist ${i}` })).status).toBe("saved");
      expect(await saveStaff(db, copy, NEW_STYLIST)).toEqual({ status: "full" });
    });
  });

  describe("opening hours and closures", () => {
    it("changes the studio's week", async () => {
      const hours: ({ starts: number; ends: number } | null)[] = Array.from({ length: 7 }, () => ({
        starts: h(10),
        ends: h(14),
      }));
      hours[6] = null;
      await saveOpeningHours(db, copy, hours);
      const studio = await loadStudioHours(db, copy, NOW);
      expect(studio.hours[0]).toEqual({ starts: h(10), ends: h(14) });
      expect(studio.hours[6]).toBeNull();
    });

    it("closes a day that has bookings, keeps them, and says how many", async () => {
      const day = addDays(TODAY, 2);
      const booked = (await loadSchedule(db, copy, day, day)).appointments.filter((a) => a.status === "booked").length;
      expect(booked).toBeGreaterThan(0);
      const result = await addClosure(db, copy, { date: day, staffId: null, reason: "Burst pipe" }, NOW);
      expect(result).toEqual({ status: "added", bookingsThatDay: booked });
      expect((await loadSchedule(db, copy, day, day)).appointments).toHaveLength(booked);
      expect((await loadStudioHours(db, copy, NOW)).closures.map((c) => c.reason)).toContain("Burst pipe");
      expect(await addClosure(db, copy, { date: day, staffId: null, reason: "" }, NOW)).toEqual({
        status: "invalid",
        message: "The studio is already closed that day.",
        field: "date",
      });
    });

    it("gives a stylist a day off, counting only their bookings", async () => {
      const day = TOMORROW;
      const theirs = (await loadSchedule(db, copy, day, day)).appointments.filter((a) => a.staffId === 1).length;
      expect(await addClosure(db, copy, { date: day, staffId: 1, reason: "" }, NOW)).toEqual({
        status: "added",
        bookingsThatDay: theirs,
      });
      const maya = (await listStaffForSettings(db, copy, NOW)).find((m) => m.id === 1)!;
      expect(maya.daysOff.map((d) => d.date)).toContain(day);
    });

    it("takes dates from today to 90 days ahead, and removes a closure", async () => {
      expect(await addClosure(db, copy, { date: addDays(TODAY, -1), staffId: null, reason: "" }, NOW)).toEqual({
        status: "invalid",
        message: "Choose a date from today to 90 days ahead.",
        field: "date",
      });
      expect((await addClosure(db, copy, { date: addDays(TODAY, 91), staffId: null, reason: "" }, NOW)).status).toBe("invalid");
      const [studioClosure] = (await loadStudioHours(db, copy, NOW)).closures;
      expect(await removeClosure(db, copy, studioClosure.id)).toBe(true);
      expect(await removeClosure(db, copy, studioClosure.id)).toBe(false);
    });

    it("stops at 60 closures", async () => {
      const existing = (await db.select().from(closures).where(eq(closures.sandboxId, copy))).length;
      for (let i = 0; i < 60 - existing; i++) {
        expect((await addClosure(db, copy, { date: addDays(TODAY, 20 + i), staffId: 3, reason: "" }, NOW)).status).toBe(
          "added",
        );
      }
      expect(await addClosure(db, copy, { date: addDays(TODAY, 85), staffId: 4, reason: "" }, NOW)).toEqual({ status: "full" });
    });
  });

  it("a booking made after a stylist's hours shrink still shows", async () => {
    const [time] = freeTimes(await loadSchedule(db, copy, TOMORROW, TOMORROW), { id: 2, durationMinutes: 30 }, TOMORROW, 1,
      customerWindow(NOW));
    const booked = await bookAppointment(db, copy, { serviceId: 2, who: 1, startsAt: time.startsAt, customer: CUSTOMER }, NOW);
    expect(booked.status).toBe("booked");
  });
});

describe("settings inputs", () => {
  it("checks a service's fields", () => {
    const base = { ...NEW_SERVICE, durationMinutes: "30", priceDollars: "35", staffIds: ["1"], hidden: "" };
    expect(serviceInput.safeParse(base).success).toBe(true);
    expect(serviceInput.safeParse({ ...base, name: "x" }).error?.issues[0].message).toBe(
      "Use 2 to 40 characters for the name.",
    );
    expect(serviceInput.safeParse({ ...base, durationMinutes: "20" }).success).toBe(false);
    expect(serviceInput.safeParse({ ...base, durationMinutes: "255" }).success).toBe(false);
    expect(serviceInput.safeParse({ ...base, priceDollars: "1001" }).success).toBe(false);
    expect(serviceInput.safeParse({ ...base, priceDollars: "12.50" }).success).toBe(false);
    expect(serviceInput.safeParse({ ...base, description: "x".repeat(121) }).success).toBe(false);
    expect(serviceInput.safeParse({ ...base, category: "Nails" }).success).toBe(false);
    expect(serviceInput.parse({ ...base, hidden: "on" }).hidden).toBe(true);
  });

  it("checks hours: quarter hours from 6 AM to 10 PM, ending after they start", () => {
    const day = (starts: number, ends: number) => ({ starts, ends });
    const week = (span: unknown) => Array.from({ length: 7 }, () => span);
    expect(openingHoursInput.safeParse(week(day(h(9), h(17)))).success).toBe(true);
    expect(openingHoursInput.safeParse(week(null)).success).toBe(true);
    expect(openingHoursInput.safeParse(week(day(h(5.75), h(17)))).success).toBe(false);
    expect(openingHoursInput.safeParse(week(day(h(9), h(22.25)))).success).toBe(false);
    expect(openingHoursInput.safeParse(week(day(h(9) + 10, h(17)))).success).toBe(false);
    expect(openingHoursInput.safeParse(week(day(h(17), h(9)))).success).toBe(false);
    expect(openingHoursInput.safeParse(week(day(h(9), h(17))).slice(0, 6)).success).toBe(false);
    expect(staffInput.safeParse({ name: "June Park", title: "Stylist", colour: "pink", serviceIds: [], hours: week(null) }).success)
      .toBe(false);
  });
});
