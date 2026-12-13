// @vitest-environment node
import { describe, expect, it } from "vitest";
import { emailSubject } from "@/features/booking/emails/details";
import { type GeneratedStudio, generateStudio, studioSchedule } from "@/features/booking/generator";
import { customerWindow, firstOpenDate } from "@/features/booking/slots";
import { addDays, atStudioTime, studioDate, weekdayOf } from "@/features/booking/time";

const HOUR = 3_600_000;

/** Every 3 hours across two weeks, plus late nights and the days the clocks change. */
const MOMENTS: Date[] = [];
for (let t = Date.parse("2026-12-07T00:00:00Z"); t <= Date.parse("2026-12-21T00:00:00Z"); t += 3 * HOUR) {
  MOMENTS.push(new Date(t));
}
MOMENTS.push(
  new Date("2026-12-15T04:50:00Z"), // 11:50 PM in New York
  new Date("2027-03-13T03:50:00Z"),
  new Date("2027-03-14T15:00:00Z"),
  new Date("2026-11-01T03:50:00Z"),
  new Date("2026-11-01T20:30:00Z"),
  new Date("2026-12-13T19:10:00Z"), // a Sunday, 2 hours 50 minutes before closing
  new Date("2026-12-13T19:50:00Z"), // a Sunday, 2 hours 10 minutes before closing
);

const STUDIOS: [Date, GeneratedStudio][] = MOMENTS.map((now) => [now, generateStudio(now)]);

const active = (g: GeneratedStudio) => g.appointments.filter((a) => a.status !== "cancelled");

describe("the generated studio", () => {
  it("is the same for the same moment", () => {
    const now = new Date("2026-12-15T17:00:00Z");
    expect(generateStudio(now)).toEqual(generateStudio(now));
  });

  it("has eight services, each done by at least two stylists, and at least two stylists every day", () => {
    const g = generateStudio(new Date("2026-12-15T17:00:00Z"));
    expect(g.services).toHaveLength(8);
    expect(g.staff).toHaveLength(4);
    for (const service of g.services) {
      expect(g.staffServices.filter((link) => link.serviceId === service.id).length).toBeGreaterThanOrEqual(2);
    }
    for (let weekday = 0; weekday < 7; weekday++) {
      expect(g.staffHours.filter((h) => h.weekday === weekday).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("never double-books a stylist and keeps every appointment inside its stylist's and the studio's hours", () => {
    for (const [, g] of STUDIOS) {
      const list = active(g);
      for (const a of list) {
        const date = studioDate(a.startsAt);
        const weekday = weekdayOf(date);
        const open = g.openingHours.find((h) => h.weekday === weekday);
        const shift = g.staffHours.find((h) => h.staffId === a.staffId && h.weekday === weekday);
        expect(open?.opens).not.toBeNull();
        expect(shift).toBeDefined();
        const from = Math.max(open!.opens!, shift!.starts);
        const to = Math.min(open!.closes!, shift!.ends);
        expect(a.startsAt.getTime()).toBeGreaterThanOrEqual(atStudioTime(date, from).getTime());
        expect(a.endsAt.getTime()).toBeLessThanOrEqual(atStudioTime(date, to).getTime());
        const clash = list.find(
          (b) => b !== a && b.staffId === a.staffId && b.startsAt < a.endsAt && a.startsAt < b.endsAt,
        );
        expect(clash).toBeUndefined();
      }
    }
  });

  it("books nothing on the studio's closed day or on a stylist's day off", () => {
    for (const [now, g] of STUDIOS) {
      for (const closure of g.closures) {
        const onIt = active(g).filter(
          (a) => studioDate(a.startsAt) === closure.date && (closure.staffId === null || a.staffId === closure.staffId),
        );
        expect(onIt, `${closure.reason} on ${closure.date}, made ${now.toISOString()}`).toEqual([]);
      }
    }
  });

  it("puts at least 6 appointments on today, and one still to come while more than 2 hours of opening remain", () => {
    for (const [now, g] of STUDIOS) {
      const today = studioDate(now);
      const todays = active(g).filter((a) => studioDate(a.startsAt) === today);
      expect(todays.length, now.toISOString()).toBeGreaterThanOrEqual(6);
      const open = g.openingHours.find((h) => h.weekday === weekdayOf(today))!;
      const closing = atStudioTime(today, open.closes!);
      if (closing.getTime() - now.getTime() > 2 * HOUR) {
        expect(todays.some((a) => a.startsAt > now), now.toISOString()).toBe(true);
      }
    }
  });

  it("lets every service be booked in the next 3 days", () => {
    for (const [now, g] of STUDIOS) {
      const schedule = studioSchedule(g);
      const window = { ...customerWindow(now), lastDate: addDays(studioDate(now), 3) };
      for (const service of g.services) {
        expect(firstOpenDate(schedule, service, "any", window, window.firstDate), `${service.name} ${now.toISOString()}`)
          .not.toBeNull();
      }
    }
  });

  it("leaves the latest appointment to end today unmarked, and marks everything else that has ended", () => {
    for (const [now, g] of STUDIOS) {
      const today = studioDate(now);
      const ended = active(g).filter((a) => a.endsAt <= now);
      const latestToday = ended
        .filter((a) => studioDate(a.startsAt) === today)
        .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime() || b.id - a.id)[0];
      for (const a of ended) {
        if (a === latestToday) expect(a.status).toBe("booked");
        else expect(["done", "no_show"]).toContain(a.status);
      }
      for (const a of active(g).filter((b) => b.endsAt > now)) expect(a.status).toBe("booked");
      for (const a of active(g).filter((b) => studioDate(b.startsAt) === today && b.endsAt <= now)) {
        expect(a.status).not.toBe("no_show");
      }
    }
  });

  it("cancels a few and makes a few past ones no-shows", () => {
    for (const [now, g] of STUDIOS) {
      const cancelled = g.appointments.filter((a) => a.status === "cancelled").length / g.appointments.length;
      expect(cancelled, now.toISOString()).toBeGreaterThanOrEqual(0.03);
      expect(cancelled, now.toISOString()).toBeLessThanOrEqual(0.1);
      const past = active(g).filter((a) => studioDate(a.startsAt) < studioDate(now));
      const noShows = past.filter((a) => a.status === "no_show").length / past.length;
      expect(noShows, now.toISOString()).toBeGreaterThanOrEqual(0.02);
      expect(noShows, now.toISOString()).toBeLessThanOrEqual(0.09);
    }
  });

  it("has confirmation emails for the 8 most recently booked upcoming appointments", () => {
    for (const [now, g] of STUDIOS) {
      const expected = active(g)
        .filter((a) => a.startsAt > now)
        .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime() || b.id - a.id)
        .slice(0, 8)
        .map((a) => a.id)
        .sort((a, b) => a - b);
      expect(g.emails.map((e) => e.appointmentId).sort((a, b) => a - b)).toEqual(expected);
      for (const email of g.emails) {
        const a = g.appointments.find((b) => b.id === email.appointmentId)!;
        expect(email.kind).toBe("confirmed");
        expect(email.subject).toBe(emailSubject("confirmed"));
        expect(email.sentAt).toEqual(a.bookedAt);
        expect(email.toEmail).toBe(a.customerEmail);
      }
    }
  });

  it("never books, or cancels, anything before it happened", () => {
    for (const [now, g] of STUDIOS) {
      for (const a of g.appointments) {
        expect(a.bookedAt.getTime()).toBeLessThanOrEqual(Math.min(a.startsAt.getTime(), now.getTime()));
        if (a.status === "cancelled") {
          expect(a.cancelledAt!.getTime()).toBeGreaterThanOrEqual(a.bookedAt.getTime());
          expect(a.cancelledAt!.getTime()).toBeLessThanOrEqual(Math.min(a.startsAt.getTime(), now.getTime()));
          expect(["customer", "studio"]).toContain(a.cancelledBy);
        } else {
          expect(a.cancelledAt ?? null).toBeNull();
        }
      }
    }
  });

  it("gives every appointment a unique 6-character reference without look-alikes, and ids from 1", () => {
    for (const [, g] of STUDIOS) {
      const refs = g.appointments.map((a) => a.ref);
      expect(new Set(refs).size).toBe(refs.length);
      for (const ref of refs) expect(ref).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
      expect(g.appointments.map((a) => a.id)).toEqual(g.appointments.map((_, i) => i + 1));
    }
  });

  it("covers the last 14 days and the next 21", () => {
    const now = new Date("2026-12-15T17:00:00Z");
    const dates = generateStudio(now).appointments.map((a) => studioDate(a.startsAt)).sort();
    expect(dates[0]).toBe("2026-12-01");
    expect(dates.at(-1)! <= "2027-01-05").toBe(true);
    expect(dates.at(-1)! >= "2026-12-30").toBe(true);
  });
});
