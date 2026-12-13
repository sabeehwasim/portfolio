// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { loadBookFlow } from "@/features/booking/book-flow";
import { loadChangeFlow } from "@/features/booking/change-flow";
import { bookAppointment } from "@/features/booking/mutations";
import { createSandbox } from "@/features/booking/sandbox";
import { addDays, studioDate } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z");
const TODAY = studioDate(NOW);
const HOUR = 60 * 60_000;

describe("changing or moving a booking", () => {
  let db: Db;
  let copy: string;
  let ref: string;
  let startsAt: Date;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
    const times = await loadBookFlow(db, copy, { service: "1", stylist: "1" }, NOW);
    if (times.step !== 3) throw new Error("expected the time step");
    startsAt = times.time.times[0].startsAt;
    const customer = { name: "Bo Brand", email: "bo@example.com", phone: null, note: null };
    const booked = await bookAppointment(db, copy, { serviceId: 1, who: 1, startsAt, customer }, NOW);
    if (booked.status !== "booked") throw new Error("expected a booking");
    ref = booked.ref;
  });

  it("locks the customer out inside two hours of the start, but lets the studio move it until it starts", async () => {
    const soon = new Date(startsAt.getTime() - HOUR);
    expect((await loadChangeFlow(db, copy, ref, {}, soon)).status).toBe("locked");
    expect((await loadChangeFlow(db, copy, ref, {}, soon, "studio")).status).toBe("ready");
    const started = new Date(startsAt.getTime() + 60_000);
    expect((await loadChangeFlow(db, copy, ref, {}, started, "studio")).status).toBe("locked");
  });

  it("offers the studio days past the customer's 28, up to 60 ahead", async () => {
    const far = addDays(TODAY, 40);
    const customer = await loadChangeFlow(db, copy, ref, { date: far }, NOW);
    const studio = await loadChangeFlow(db, copy, ref, { date: far }, NOW, "studio");
    if (customer.status !== "ready" || studio.status !== "ready") throw new Error("expected both ready");
    expect(customer.time.date <= addDays(TODAY, 28)).toBe(true);
    expect(studio.time.days.map((d) => d.date)).toContain(far);
  });
});
