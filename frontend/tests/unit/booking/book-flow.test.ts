// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { bookHref, loadBookFlow } from "@/features/booking/book-flow";
import { bookAppointment } from "@/features/booking/mutations";
import { createSandbox } from "@/features/booking/sandbox";
import { addDays, studioDate } from "@/features/booking/time";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z");
const TODAY = studioDate(NOW);

describe("the booking steps' address", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  const flow = (params: Record<string, string>) => loadBookFlow(db, copy, params, NOW);

  it("starts at the service step, and falls back to it for a service that isn't offered", async () => {
    expect((await flow({})).step).toBe(1);
    expect((await flow({ service: "abc" })).step).toBe(1);
    expect((await flow({ service: "99", stylist: "1" })).step).toBe(1);
  });

  it("asks for a stylist when the one given doesn't do the service", async () => {
    const result = await flow({ service: "3", stylist: "1" }); // Maya doesn't trim beards
    expect(result.step).toBe(2);
    if (result.step !== 2) return;
    expect(result.stylists.map((s) => s.name)).toEqual(["Leo Brandt", "Sam Ruiz"]);
  });

  it("opens the time step on the first day with a free time, inside the 28 days", async () => {
    const result = await flow({ service: "1", stylist: "any" });
    expect(result.step).toBe(3);
    if (result.step !== 3) return;
    expect(result.time.date >= TODAY).toBe(true);
    expect(result.time.times.length).toBeGreaterThan(0);
    expect(result.time.days).toHaveLength(7);
    expect(result.time.days[0].date).toBe(TODAY);
    const far = await flow({ service: "1", stylist: "any", date: addDays(TODAY, 40) });
    expect(far.step === 3 && far.time.date <= addDays(TODAY, 28)).toBe(true);
    const week3 = await flow({ service: "1", stylist: "any", date: addDays(TODAY, 15) });
    if (week3.step !== 3) throw new Error("expected the time step");
    expect(week3.time.days[0].date).toBe(addDays(TODAY, 14));
    expect(week3.time.earlier).not.toBeNull();
  });

  it("goes to the details for a free time, and back to that day's times when it isn't free", async () => {
    const times = await flow({ service: "1", stylist: "any" });
    if (times.step !== 3) throw new Error("expected the time step");
    const [first] = times.time.times;
    const details = await flow({ service: "1", stylist: "any", start: first.startsAt.toISOString() });
    expect(details.step).toBe(4);
    const odd = new Date(first.startsAt.getTime() + 7 * 60_000).toISOString();
    expect(await flow({ service: "1", stylist: "any", start: odd })).toMatchObject({ step: 3, gone: null });

    const maya = await flow({ service: "1", stylist: "1" });
    if (maya.step !== 3) throw new Error("expected the time step");
    const [time] = maya.time.times;
    const customer = { name: "Bo Brand", email: "bo@example.com", phone: null, note: null };
    await bookAppointment(db, copy, { serviceId: 1, who: 1, startsAt: time.startsAt, customer }, NOW);
    const back = await flow({ service: "1", stylist: "1", start: time.startsAt.toISOString() });
    expect(back).toMatchObject({ step: 3, gone: "taken" });
    if (back.step === 3) expect(back.time.date).toBe(studioDate(time.startsAt));
  });

  it("says a time that ran past the 2-hour notice is no longer available, not taken", async () => {
    const soon = new Date(NOW.getTime() + 30 * 60_000).toISOString(); // 12:30 PM, inside the notice
    const result = await flow({ service: "1", stylist: "any", start: soon });
    expect(result).toMatchObject({ step: 3, gone: "unavailable" });
    if (result.step === 3) expect(result.time.date).toBe(TODAY);
  });

  it("treats a date that doesn't exist as no date", async () => {
    const plain = await flow({ service: "1", stylist: "any" });
    const odd = await flow({ service: "1", stylist: "any", date: "2026-12-99" });
    if (plain.step !== 3 || odd.step !== 3) throw new Error("expected the time step");
    expect(odd.time.date).toBe(plain.time.date);
    expect(odd.time.times).toEqual(plain.time.times);
  });

  it("writes the address of each step", () => {
    expect(bookHref({})).toBe("/booking/demo");
    expect(bookHref({ service: 1, stylist: "any", start: new Date("2026-12-16T15:00:00Z") })).toBe(
      "/booking/demo?service=1&stylist=any&start=2026-12-16T15%3A00%3A00.000Z",
    );
  });
});
