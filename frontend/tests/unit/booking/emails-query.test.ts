// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { bookAppointment } from "@/features/booking/mutations";
import { findEmail, freshEmailCount, listEmails } from "@/features/booking/queries/emails";
import { loadSchedule } from "@/features/booking/queries/schedule";
import { createSandbox } from "@/features/booking/sandbox";
import { customerWindow, freeTimes } from "@/features/booking/slots";
import { addDays, studioDate } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const MADE = new Date("2026-12-15T17:00:00Z");
const LATER = new Date("2026-12-15T17:20:00Z");
const TOMORROW = addDays(studioDate(MADE), 1);

describe("Sent emails", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, MADE);
  });

  it("lists the generated emails newest first, none of them new", async () => {
    const list = await listEmails(db, copy);
    expect(list).toHaveLength(8);
    expect(list.every((email) => !email.fresh)).toBe(true);
    const times = list.map((email) => email.sentAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(await freshEmailCount(db, copy)).toBe(0);
  });

  it("marks the emails the visitor's own actions sent as new, and finds one with its details", async () => {
    const schedule = await loadSchedule(db, copy, TOMORROW, TOMORROW);
    const [time] = freeTimes(schedule, { id: 2, durationMinutes: 30 }, TOMORROW, "any", customerWindow(LATER));
    const customer = { name: "Ada Ashby", email: "ada@example.com", phone: null, note: null };
    const booked = await bookAppointment(db, copy, { serviceId: 2, who: "any", startsAt: time.startsAt, customer }, LATER);
    if (booked.status !== "booked") throw new Error("expected a booking");

    const [newest, ...rest] = await listEmails(db, copy);
    expect(newest).toMatchObject({ kind: "confirmed", fresh: true, toName: "Ada Ashby", toEmail: "ada@example.com" });
    expect(rest.every((email) => !email.fresh)).toBe(true);
    expect(await freshEmailCount(db, copy)).toBe(1);

    const email = await findEmail(db, copy, newest.id);
    expect(email?.details).toMatchObject({ ref: booked.ref, firstName: "Ada", service: "Short cut" });
    expect(email?.subject).toBe("Your Fernlow booking is confirmed");
    expect(await findEmail(db, copy, 999)).toBeNull();
    const other = await createSandbox(db, LATER);
    expect(await findEmail(db, other, newest.id)).toBeNull();
    expect(await freshEmailCount(db, other)).toBe(0);
  });
});
