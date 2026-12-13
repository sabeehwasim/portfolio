// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { calendarFile } from "@/features/booking/calendar-file";
import { BUSY_MESSAGE } from "@/features/booking/copy";
import { BOOKING_LIMITS } from "@/features/booking/limits";
import { createSandbox } from "@/features/booking/sandbox";
import { findEmail, listEmails } from "@/features/booking/queries/emails";
import { checkRateLimit } from "@/lib/rate-limit";
import { signSandboxId } from "@/lib/signed-id";
import { createTestDb } from "../../helpers/test-db";

const { jar, current } = vi.hoisted(() => ({
  jar: { get: vi.fn() },
  current: { db: undefined as Db | undefined },
}));

vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("@/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/db/client")>()),
  getDb: () => current.db,
}));

const SECRET = "unit-test-secret";
let db: Db;
let copy: string;
let ref: string;

beforeEach(async () => {
  db = await createTestDb();
  current.db = db;
  vi.stubEnv("SESSION_SECRET", SECRET);
  copy = await createSandbox(db, new Date());
  jar.get.mockReturnValue({ value: signSandboxId(copy, SECRET) });
  const [email] = await listEmails(db, copy);
  ref = (await findEmail(db, copy, email.id))?.details.ref ?? "";
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the calendar file route", () => {
  it("sends the booking as a calendar file to download, never cached", async () => {
    const response = await calendarFile(ref);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="fernlow-${ref}.ics"`);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).toContain(`UID:${ref}@fernlow.example`);
  });

  it("answers 404 for a reference that isn't in the copy or isn't a reference", async () => {
    expect((await calendarFile("ZZZZZZ")).status).toBe(404);
    expect((await calendarFile("../etc")).status).toBe(404);
  });

  it("sends a visitor without a live copy back to the start", async () => {
    jar.get.mockReturnValue(undefined);
    const response = await calendarFile(ref);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/booking/demo");
  });

  it("says busy past the hourly limit", async () => {
    for (let i = 0; i < BOOKING_LIMITS.calendar.limit; i++) {
      await checkRateLimit(db, { ...BOOKING_LIMITS.calendar, clientKey: copy, now: new Date() });
    }
    const response = await calendarFile(ref);
    expect(response.status).toBe(429);
    expect(await response.text()).toBe(BUSY_MESSAGE);
  });
});
