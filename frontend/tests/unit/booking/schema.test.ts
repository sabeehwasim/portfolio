// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { appointments, bookingSandboxes, emails, services, staff } from "@/db/schema";
import { createTestDb } from "../../helpers/test-db";

const DAY = "2026-12-15T";
const at = (time: string) => new Date(`${DAY}${time}:00Z`);

async function newCopy(db: Db): Promise<string> {
  const [row] = await db.insert(bookingSandboxes).values({}).returning({ id: bookingSandboxes.id });
  await db.insert(services).values({ sandboxId: row.id, id: 1, name: "Cut and finish", category: "Cuts",
    durationMinutes: 60, priceCents: 6800, position: 1 });
  await db.insert(staff).values([
    { sandboxId: row.id, id: 1, name: "Maya Okafor", title: "Senior stylist", colour: "fern", position: 1 },
    { sandboxId: row.id, id: 2, name: "Leo Brandt", title: "Barber", colour: "plum", position: 2 },
  ]);
  return row.id;
}

let refs = 0;
function appointment(sandboxId: string, id: number, from: string, to: string, extra: Partial<typeof appointments.$inferInsert> = {}) {
  refs += 1;
  return {
    sandboxId, id, ref: `REF${String(refs).padStart(3, "2")}`, serviceId: 1, staffId: 1, startsAt: at(from),
    endsAt: at(to), status: "booked" as const, priceCents: 6800, serviceName: "Cut and finish",
    customerName: "Ava Bennett", customerEmail: "ava.bennett@example.com", bookedAt: at("09:00"), ...extra,
  };
}

/** The Postgres error code under whatever the driver and Drizzle wrapped it in. */
function codeOf(error: unknown): string | undefined {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

async function failure(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return codeOf(error);
  }
  return "no error";
}

describe("booking schema", () => {
  let db: Db;
  let copy: string;
  beforeEach(async () => {
    db = await createTestDb();
    copy = await newCopy(db);
  });

  it("refuses a second appointment that overlaps the first for the same stylist", async () => {
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00"));
    expect(await failure(db.insert(appointments).values(appointment(copy, 2, "15:30", "16:30")))).toBe("23P01");
  });

  it("lets back-to-back appointments touch", async () => {
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00"));
    await db.insert(appointments).values(appointment(copy, 2, "16:00", "16:30"));
    await db.insert(appointments).values(appointment(copy, 3, "14:30", "15:00"));
    expect(await db.select().from(appointments)).toHaveLength(3);
  });

  it("frees the time of a cancelled appointment", async () => {
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00", { status: "cancelled" }));
    await db.insert(appointments).values(appointment(copy, 2, "15:00", "16:00"));
    expect(await db.select().from(appointments)).toHaveLength(2);
  });

  it("refuses to move an appointment onto another one", async () => {
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00"));
    await db.insert(appointments).values(appointment(copy, 2, "17:00", "18:00"));
    const move = db.update(appointments).set({ startsAt: at("15:30"), endsAt: at("16:30") }).where(eq(appointments.id, 2));
    expect(await failure(move)).toBe("23P01");
  });

  it("keeps exactly one of two bookings sent at the same moment", async () => {
    const results = await Promise.allSettled([
      db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00")),
      db.insert(appointments).values(appointment(copy, 2, "15:15", "16:15")),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [rejected] = results.filter((r) => r.status === "rejected");
    expect(codeOf(rejected.reason)).toBe("23P01");
  });

  it("doesn't clash across stylists or copies", async () => {
    const other = await newCopy(db);
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00"));
    await db.insert(appointments).values(appointment(copy, 2, "15:00", "16:00", { staffId: 2 }));
    await db.insert(appointments).values(appointment(other, 1, "15:00", "16:00"));
    expect(await db.select().from(appointments)).toHaveLength(3);
  });

  it("refuses an appointment that ends before it starts", async () => {
    expect(await failure(db.insert(appointments).values(appointment(copy, 1, "16:00", "15:00")))).toBe("23514");
  });

  it("deletes a copy's rows with its sandbox", async () => {
    await db.insert(appointments).values(appointment(copy, 1, "15:00", "16:00"));
    await db.insert(emails).values({ sandboxId: copy, id: 1, appointmentId: 1, kind: "confirmed", toName: "Ava Bennett",
      toEmail: "ava.bennett@example.com", subject: "Your Fernlow booking is confirmed", sentAt: at("09:00"), details: {} });
    await db.delete(bookingSandboxes).where(eq(bookingSandboxes.id, copy));
    expect(await db.select().from(appointments)).toEqual([]);
    expect(await db.select().from(emails)).toEqual([]);
    expect(await db.select().from(services)).toEqual([]);
  });
});
