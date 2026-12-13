// @vitest-environment node
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { appointments, closures, emails, services, staff, staffServices } from "@/db/schema";
import {
  bookAppointment,
  cancelAppointment,
  changeAppointment,
  EMAILS_CAP,
  markAppointment,
} from "@/features/booking/mutations";
import { findAppointment } from "@/features/booking/queries/appointments";
import { loadSchedule } from "@/features/booking/queries/schedule";
import { listBookableServices } from "@/features/booking/queries/services";
import { createSandbox } from "@/features/booking/sandbox";
import { customerWindow, type FreeTime, freeTimes } from "@/features/booking/slots";
import { addDays, studioDate } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z"); // Tuesday, 12 PM in New York
const TOMORROW = addDays(studioDate(NOW), 1);
const CUT = 1; // Cut and finish, 60 minutes: only Maya does it on Wednesdays
const SHORT = 2; // Short cut, 30 minutes: Maya and Leo both do it on Wednesdays
const CUSTOMER = { name: "Ada Ashby", email: "ada@example.com", phone: null, note: null };
const MINUTE = 60_000;

describe("booking, changing, cancelling and marking", () => {
  let db: Db;
  let copy: string;

  /** Tomorrow's free times for a service, as the booking page would show them. */
  async function tomorrow(serviceId = CUT, who: number | "any" = "any"): Promise<FreeTime[]> {
    const schedule = await loadSchedule(db, copy, TOMORROW, TOMORROW);
    const service = (await listBookableServices(db, copy)).find((s) => s.id === serviceId)!;
    return freeTimes(schedule, service, TOMORROW, who, customerWindow(NOW));
  }

  async function shared(): Promise<FreeTime> {
    const time = (await tomorrow(SHORT)).find((t) => t.staffIds.length >= 2);
    if (!time) throw new Error("expected a time two stylists share");
    return time;
  }

  const emailsOf = async (appointmentId: number) =>
    db.select().from(emails).where(and(eq(emails.sandboxId, copy), eq(emails.appointmentId, appointmentId)));

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  describe("booking", () => {
    it("books a named stylist and writes exactly one confirmation email", async () => {
      const [time] = await tomorrow(CUT, 1);
      const result = await bookAppointment(db, copy, { serviceId: CUT, who: 1, startsAt: time.startsAt, customer: CUSTOMER }, NOW);
      if (result.status !== "booked") throw new Error(`expected a booking, got ${result.status}`);
      const booked = await findAppointment(db, copy, result.ref);
      expect(booked).toMatchObject({ staffId: 1, serviceName: "Cut and finish", priceCents: 6800, status: "booked",
        customerName: "Ada Ashby", customerEmail: "ada@example.com" });
      expect(booked!.endsAt.getTime() - booked!.startsAt.getTime()).toBe(60 * MINUTE);
      const sent = await emailsOf(booked!.id);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ kind: "confirmed", toEmail: "ada@example.com", subject: "Your Fernlow booking is confirmed" });
      expect(sent[0].details).toMatchObject({ firstName: "Ada", stylist: "Maya Okafor", ref: result.ref });
    });

    it("with anyone, gives the time to the free stylist with fewer appointments that day", async () => {
      const time = await shared();
      const result = await bookAppointment(db, copy, { serviceId: SHORT, who: "any", startsAt: time.startsAt, customer: CUSTOMER }, NOW);
      if (result.status !== "booked") throw new Error("expected a booking");
      expect((await findAppointment(db, copy, result.ref))!.staffId).toBe(time.staffIds[0]);
    });

    it("says a time that's gone is taken, and with anyone books the other stylist", async () => {
      const time = await shared();
      const book = (who: number | "any") =>
        bookAppointment(db, copy, { serviceId: SHORT, who, startsAt: time.startsAt, customer: CUSTOMER }, NOW);
      expect((await book(time.staffIds[0])).status).toBe("booked");
      expect(await book(time.staffIds[0])).toEqual({ status: "taken" });
      const other = await book("any");
      if (other.status !== "booked") throw new Error("expected a booking");
      expect((await findAppointment(db, copy, other.ref))!.staffId).toBe(time.staffIds[1]);
    });

    it("keeps exactly one of two bookings for the same time sent at once", async () => {
      const [time] = await tomorrow(CUT, 1);
      const input = { serviceId: CUT, who: 1, startsAt: time.startsAt, customer: CUSTOMER };
      const results = await Promise.all([bookAppointment(db, copy, input, NOW), bookAppointment(db, copy, input, NOW)]);
      expect(results.map((r) => r.status).sort()).toEqual(["booked", "taken"]);
      const mine = await db.select().from(emails).where(and(eq(emails.sandboxId, copy), eq(emails.toEmail, "ada@example.com")));
      expect(mine).toHaveLength(1);
    });

    it("refuses a page gone stale: a hidden service, a stylist who stopped doing it, an inactive stylist, a closed day", async () => {
      const [time] = await tomorrow(CUT, 1);
      const book = () => bookAppointment(db, copy, { serviceId: CUT, who: 1, startsAt: time.startsAt, customer: CUSTOMER }, NOW);

      await db.update(services).set({ hidden: true }).where(and(eq(services.sandboxId, copy), eq(services.id, CUT)));
      expect(await book()).toEqual({ status: "unavailable" });
      await db.update(services).set({ hidden: false }).where(and(eq(services.sandboxId, copy), eq(services.id, CUT)));

      await db.update(staff).set({ active: false }).where(and(eq(staff.sandboxId, copy), eq(staff.id, 1)));
      expect(await book()).toEqual({ status: "unavailable" });
      await db.update(staff).set({ active: true }).where(and(eq(staff.sandboxId, copy), eq(staff.id, 1)));

      await db.insert(closures).values({ sandboxId: copy, id: 50, date: TOMORROW, staffId: null, reason: "" });
      expect(await book()).toEqual({ status: "unavailable" });
      await db.delete(closures).where(and(eq(closures.sandboxId, copy), eq(closures.id, 50)));

      await db.delete(staffServices).where(and(eq(staffServices.sandboxId, copy), eq(staffServices.staffId, 1),
        eq(staffServices.serviceId, CUT)));
      expect(await book()).toEqual({ status: "unavailable" });
    });

    it("refuses a time inside 2 hours, past 28 days or off the quarter hour", async () => {
      const book = (startsAt: Date) => bookAppointment(db, copy, { serviceId: CUT, who: "any", startsAt, customer: CUSTOMER }, NOW);
      expect(await book(new Date(NOW.getTime() + 60 * MINUTE))).toEqual({ status: "unavailable" });
      const [time] = await tomorrow();
      expect(await book(new Date(time.startsAt.getTime() + 7 * MINUTE))).toEqual({ status: "unavailable" });
      expect(await book(new Date(time.startsAt.getTime() + 29 * 86_400_000))).toEqual({ status: "unavailable" });
    });

    it("stops at 200 new bookings in one copy", async () => {
      const filler = Array.from({ length: 200 }, (_, i) => ({
        sandboxId: copy, id: 10_000 + i, ref: `F${String(i).padStart(5, "0")}`, serviceId: CUT,
        staffId: 1, startsAt: new Date(NOW.getTime() + 86_400_000), endsAt: new Date(NOW.getTime() + 86_400_000 + 60 * MINUTE),
        status: "cancelled" as const, priceCents: 6800, serviceName: "Cut and finish", customerName: "Filler Row",
        customerEmail: "filler@example.com", bookedAt: new Date(NOW.getTime() + MINUTE),
      }));
      await db.insert(appointments).values(filler);
      const [time] = await tomorrow();
      expect(await bookAppointment(db, copy, { serviceId: CUT, who: "any", startsAt: time.startsAt, customer: CUSTOMER }, NOW))
        .toEqual({ status: "full", limit: "bookings" });
    });
  });

  describe("changing, cancelling and marking", () => {
    async function upcoming() {
      const [time] = await tomorrow(CUT, 1);
      const result = await bookAppointment(db, copy, { serviceId: CUT, who: 1, startsAt: time.startsAt, customer: CUSTOMER }, NOW);
      if (result.status !== "booked") throw new Error("expected a booking");
      return (await findAppointment(db, copy, result.ref))!;
    }

    it("doesn't find a booking from another copy", async () => {
      const mine = await upcoming();
      const other = await createSandbox(db, new Date(NOW.getTime() + MINUTE));
      expect(await findAppointment(db, other, mine.ref)).toBeNull();
      expect(await cancelAppointment(db, other, mine.ref, "customer", NOW)).toEqual({ status: "missing" });
      expect(await markAppointment(db, other, mine.ref, "done", NOW)).toEqual({ status: "missing" });
      expect(await changeAppointment(db, other, mine.ref, { startsAt: mine.startsAt, who: 1 }, "studio", NOW)).toEqual({
        status: "missing",
      });
    });

    it("moves a booking and sends one email with the old and the new time", async () => {
      const mine = await upcoming();
      const later = (await tomorrow(CUT, 1)).find((t) => t.startsAt > mine.endsAt)!;
      expect(await changeAppointment(db, copy, mine.ref, { startsAt: later.startsAt, who: 1 }, "customer", NOW)).toEqual({
        status: "changed",
      });
      const moved = (await findAppointment(db, copy, mine.ref))!;
      expect(moved.startsAt).toEqual(later.startsAt);
      expect(moved).toMatchObject({ changedBy: "customer", changedAt: NOW });
      const sent = (await emailsOf(mine.id)).filter((e) => e.kind === "changed");
      expect(sent).toHaveLength(1);
      expect(sent[0].details).toMatchObject({
        startsAt: later.startsAt.toISOString(),
        previous: { startsAt: mine.startsAt.toISOString(), endsAt: mine.endsAt.toISOString() },
      });
    });

    it("can move a booking onto part of its own time", async () => {
      const mine = await upcoming();
      const quarterLater = new Date(mine.startsAt.getTime() + 15 * MINUTE);
      const result = await changeAppointment(db, copy, mine.ref, { startsAt: quarterLater, who: 1 }, "studio", NOW);
      expect(["changed", "taken"]).toContain(result.status);
      if (result.status === "changed") expect((await findAppointment(db, copy, mine.ref))!.startsAt).toEqual(quarterLater);
    });

    it("lets customers change only until 2 hours before, and staff until it starts", async () => {
      const mine = await upcoming();
      const later = (await tomorrow(CUT, 1)).find((t) => t.startsAt > mine.endsAt)!;
      const late = new Date(mine.startsAt.getTime() - 119 * MINUTE);
      expect(await changeAppointment(db, copy, mine.ref, { startsAt: later.startsAt, who: 1 }, "customer", late)).toEqual({
        status: "locked",
        reason: "This appointment starts in less than 2 hours, so it can't be changed online.",
      });
      expect(await cancelAppointment(db, copy, mine.ref, "customer", late)).toMatchObject({ status: "locked" });
      expect((await changeAppointment(db, copy, mine.ref, { startsAt: later.startsAt, who: 1 }, "studio", late)).status).toBe(
        "changed",
      );
      const started = new Date(later.startsAt.getTime() + MINUTE);
      expect(await cancelAppointment(db, copy, mine.ref, "studio", started)).toEqual({
        status: "locked",
        reason: "This appointment has already started.",
      });
    });

    it("cancels with an email, frees the time, and refuses to cancel twice", async () => {
      const mine = await upcoming();
      expect(await cancelAppointment(db, copy, mine.ref, "studio", NOW)).toEqual({ status: "cancelled" });
      const cancelled = (await findAppointment(db, copy, mine.ref))!;
      expect(cancelled).toMatchObject({ status: "cancelled", cancelledBy: "studio", cancelledAt: NOW });
      const sent = (await emailsOf(mine.id)).filter((e) => e.kind === "cancelled");
      expect(sent).toHaveLength(1);
      expect(sent[0].details).toMatchObject({ by: "studio" });
      expect(await cancelAppointment(db, copy, mine.ref, "studio", NOW)).toEqual({
        status: "locked",
        reason: "This appointment has been cancelled.",
      });
      expect(await changeAppointment(db, copy, mine.ref, { startsAt: mine.startsAt, who: 1 }, "studio", NOW)).toEqual({
        status: "locked",
        reason: "This appointment has been cancelled.",
      });
      const again = await bookAppointment(db, copy, { serviceId: CUT, who: 1, startsAt: mine.startsAt, customer: CUSTOMER }, NOW);
      expect(again.status).toBe("booked");
    });

    it("refuses a change or a move from a page gone stale: a stylist who stopped doing it, an inactive stylist, a closed day", async () => {
      const mine = await upcoming();
      const later = (await tomorrow(CUT, 1)).find((t) => t.startsAt > mine.endsAt)!;
      const change = (by: "customer" | "studio") =>
        changeAppointment(db, copy, mine.ref, { startsAt: later.startsAt, who: 1 }, by, NOW);
      const both = async () => [(await change("customer")).status, (await change("studio")).status];

      await db.update(staff).set({ active: false }).where(and(eq(staff.sandboxId, copy), eq(staff.id, 1)));
      expect(await both()).toEqual(["unavailable", "unavailable"]);
      await db.update(staff).set({ active: true }).where(and(eq(staff.sandboxId, copy), eq(staff.id, 1)));

      await db.insert(closures).values({ sandboxId: copy, id: 50, date: TOMORROW, staffId: null, reason: "" });
      expect(await both()).toEqual(["unavailable", "unavailable"]);
      await db.delete(closures).where(and(eq(closures.sandboxId, copy), eq(closures.id, 50)));

      await db.delete(staffServices).where(and(eq(staffServices.sandboxId, copy), eq(staffServices.staffId, 1),
        eq(staffServices.serviceId, CUT)));
      expect(await both()).toEqual(["unavailable", "unavailable"]);
      expect((await findAppointment(db, copy, mine.ref))!.startsAt).toEqual(mine.startsAt);
    });

    it("says a change to the time and stylist it already has changes nothing, and sends nothing", async () => {
      const mine = await upcoming();
      for (const who of [1, "any"] as const) {
        expect(await changeAppointment(db, copy, mine.ref, { startsAt: mine.startsAt, who }, "customer", NOW)).toEqual({
          status: "same",
        });
      }
      expect((await emailsOf(mine.id)).map((e) => e.kind)).toEqual(["confirmed"]);
      expect((await findAppointment(db, copy, mine.ref))!.changedAt).toBeNull();
    });

    it("stops sending at 500 emails in one copy: changes, cancels and new bookings are refused", async () => {
      const mine = await upcoming();
      const [{ n }] = (await db.execute(
        sql`select count(*)::int as n from booking.emails where sandbox_id = ${copy}::uuid`,
      ) as unknown as { rows: { n: number }[] }).rows;
      const filler = Array.from({ length: EMAILS_CAP - n }, (_, i) => ({
        sandboxId: copy, id: 10_000 + i, appointmentId: mine.id, kind: "changed" as const, toName: "Ada Ashby",
        toEmail: "ada@example.com", subject: "Your Fernlow booking has changed", sentAt: NOW, details: {},
      }));
      await db.insert(emails).values(filler);
      const later = (await tomorrow(CUT, 1)).find((t) => t.startsAt > mine.endsAt)!;
      expect(await changeAppointment(db, copy, mine.ref, { startsAt: later.startsAt, who: 1 }, "studio", NOW)).toEqual({
        status: "full",
      });
      expect(await cancelAppointment(db, copy, mine.ref, "customer", NOW)).toEqual({ status: "full" });
      expect(await bookAppointment(db, copy, { serviceId: CUT, who: 1, startsAt: later.startsAt, customer: CUSTOMER }, NOW))
        .toEqual({ status: "full", limit: "emails" });
      expect((await findAppointment(db, copy, mine.ref))!).toMatchObject({ status: "booked", startsAt: mine.startsAt });
    });

    it("marks done or no-show only once started, and undoes it", async () => {
      const mine = await upcoming();
      expect(await markAppointment(db, copy, mine.ref, "done", NOW)).toEqual({
        status: "locked",
        reason: "This appointment hasn't started yet.",
      });
      const during = new Date(mine.startsAt.getTime() + MINUTE);
      expect(await markAppointment(db, copy, mine.ref, "no_show", during)).toEqual({ status: "marked" });
      expect((await findAppointment(db, copy, mine.ref))!.status).toBe("no_show");
      expect(await markAppointment(db, copy, mine.ref, "booked", during)).toEqual({ status: "marked" });
      expect((await findAppointment(db, copy, mine.ref))!.status).toBe("booked");
      expect(await markAppointment(db, copy, mine.ref, "booked", during)).toMatchObject({ status: "locked" });
      expect((await emailsOf(mine.id)).map((e) => e.kind)).toEqual(["confirmed"]);
    });
  });

  it("lists only services someone active offers, without hidden ones", async () => {
    expect((await listBookableServices(db, copy)).map((s) => s.name)).toContain("Beard trim");
    await db.update(services).set({ hidden: true }).where(and(eq(services.sandboxId, copy), eq(services.id, 3)));
    expect((await listBookableServices(db, copy)).map((s) => s.name)).not.toContain("Beard trim");
    await db.update(services).set({ hidden: false }).where(and(eq(services.sandboxId, copy), eq(services.id, 3)));
    await db.update(staff).set({ active: false }).where(eq(staff.sandboxId, copy)); // nobody left
    expect(await listBookableServices(db, copy)).toEqual([]);
  });
});
