// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/nightly/route";
import { count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, bookingSandboxes, landingSignups, products, rateLimits, sandboxes, scraperPages } from "@/db/schema";
import { createSandbox as createBookingSandbox, purgeOldBookingSandboxes } from "@/features/booking/sandbox";
import { createSandbox, purgeOldDashboardSandboxes } from "@/features/dashboard/sandbox";
import { purgeLandingSignups } from "@/features/landing/store";
import { purgeScraperPages } from "@/features/scraper/purge";
import { NIGHTLY_JOBS, type NightlyJob, isAuthorizedCron, purgeOldRateLimits, runNightlyJobs } from "@/lib/nightly";
import { createTestDb } from "../helpers/test-db";

const { current } = vi.hoisted(() => ({ current: { db: undefined as Db | undefined } }));

// The route's database: a test database once a test sets one, otherwise the real lookup from DATABASE_URL.
vi.mock("@/db/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/db/client")>();
  return { ...original, getDb: () => current.db ?? original.getDb() };
});

const HOUR = 3600 * 1000;
const NOW = new Date("2026-12-11T03:00:00Z");

describe("isAuthorizedCron", () => {
  it.each([undefined, ""])("rejects everything when the secret is %j", (secret) => {
    for (const header of [null, "Bearer ", "Bearer undefined"]) {
      expect(isAuthorizedCron(header, secret)).toBe(false);
    }
  });

  it("accepts only the exact bearer token", () => {
    expect(isAuthorizedCron("Bearer s3cret", "s3cret")).toBe(true);
    for (const header of [null, "s3cret", "Bearer S3CRET", "Bearer s3cret ", "Bearer s3cre"]) {
      expect(isAuthorizedCron(header, "s3cret")).toBe(false);
    }
  });
});

describe("with a database", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("runNightlyJobs runs every job and reports a failing one without stopping", async () => {
    const job = (name: string, run: NightlyJob["run"]): NightlyJob => ({ name, run });
    const results = await runNightlyJobs(
      db,
      [
        job("first", async () => 2),
        job("second", async () => {
          throw new Error("boom");
        }),
        job("third", async () => 0),
      ],
      NOW,
    );
    expect(results).toEqual([
      { name: "first", removed: 2 },
      { name: "second", error: "boom" },
      { name: "third", removed: 0 },
    ]);
  });

  it("purgeOldRateLimits removes rate-limit rows older than a day and keeps newer ones", async () => {
    await db.insert(rateLimits).values([
      { key: "a:old", windowStart: new Date(NOW.getTime() - 25 * HOUR), count: 1 },
      { key: "b:old", windowStart: new Date(NOW.getTime() - 25 * HOUR), count: 3 },
      { key: "a:recent", windowStart: new Date(NOW.getTime() - 23 * HOUR), count: 1 },
    ]);
    expect(purgeOldRateLimits.name).toBe("purge-old-rate-limits");
    expect(await purgeOldRateLimits.run(db, NOW)).toBe(2);
    const left = await db.select({ key: rateLimits.key }).from(rateLimits);
    expect(left).toEqual([{ key: "a:recent" }]);
  });

  it("purges dashboard copies made more than 24 hours ago, with their rows", async () => {
    const productsOf = async (id: string) =>
      (await db.select({ n: count() }).from(products).where(eq(products.sandboxId, id)))[0].n;
    const old = await createSandbox(db, new Date(NOW.getTime() - 25 * HOUR));
    const recent = await createSandbox(db, new Date(NOW.getTime() - HOUR));
    expect(await productsOf(old)).toBe(40);

    expect(purgeOldDashboardSandboxes.name).toBe("purge-old-dashboard-sandboxes");
    expect(await purgeOldDashboardSandboxes.run(db, NOW)).toBe(1);
    expect(await db.select({ id: sandboxes.id }).from(sandboxes)).toEqual([{ id: recent }]);
    expect(await productsOf(old)).toBe(0);
    expect(await purgeOldDashboardSandboxes.run(db, NOW)).toBe(0);
  });

  it("purges booking copies made more than 24 hours ago, with their rows", async () => {
    const appointmentsOf = async (id: string) =>
      (await db.select({ n: count() }).from(appointments).where(eq(appointments.sandboxId, id)))[0].n;
    const old = await createBookingSandbox(db, new Date(NOW.getTime() - 25 * HOUR));
    const recent = await createBookingSandbox(db, new Date(NOW.getTime() - HOUR));
    expect(await appointmentsOf(old)).toBeGreaterThan(0);

    expect(purgeOldBookingSandboxes.name).toBe("purge-old-booking-sandboxes");
    expect(await purgeOldBookingSandboxes.run(db, NOW)).toBe(1);
    expect(await db.select({ id: bookingSandboxes.id }).from(bookingSandboxes)).toEqual([{ id: recent }]);
    expect(await appointmentsOf(old)).toBe(0);
    expect(await purgeOldBookingSandboxes.run(db, NOW)).toBe(0);
  });

  it("deletes every waitlist sign-up each night", async () => {
    const signup = (firstName: string, createdAt: Date) => ({
      firstName,
      emailKey: firstName,
      emailMasked: "x•••@example.com",
      jar: "wide",
      bakes: "weekly",
      createdAt,
    });
    await db
      .insert(landingSignups)
      .values([signup("old", new Date(NOW.getTime() - 25 * HOUR)), signup("recent", new Date(NOW.getTime() - HOUR))]);
    expect(purgeLandingSignups.name).toBe("purge-landing-signups");
    expect(await purgeLandingSignups.run(db, NOW)).toBe(2);
    expect(await db.select().from(landingSignups)).toEqual([]);
  });

  it("deletes saved scraper pages more than 30 days old", async () => {
    const DAY = 24 * HOUR;
    const page = (url: string, age: number) => ({
      url,
      fetchedAt: new Date(NOW.getTime() - age),
      parser: 1,
      data: { pages: 1, books: [] },
    });
    await db
      .insert(scraperPages)
      .values([page("https://books.toscrape.com/old", 31 * DAY), page("https://books.toscrape.com/recent", DAY)]);
    expect(purgeScraperPages.name).toBe("purge-scraper-pages");
    expect(await purgeScraperPages.run(db, NOW)).toBe(1);
    expect(await db.select({ url: scraperPages.url }).from(scraperPages)).toEqual([
      { url: "https://books.toscrape.com/recent" },
    ]);
  });

  it("runs every project's cleanup each night", () => {
    expect(NIGHTLY_JOBS.map((job) => job.name)).toEqual([
      "purge-old-rate-limits",
      "purge-old-dashboard-sandboxes",
      "purge-old-booking-sandboxes",
      "purge-landing-signups",
      "purge-scraper-pages",
      "clear-forms-sheet",
    ]);
  });
});

describe("GET /api/cron/nightly", () => {
  let saved: string | undefined;

  beforeEach(() => {
    saved = process.env.CRON_SECRET;
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = saved;
    current.db = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const authorised = () =>
    GET(new Request("http://localhost/api/cron/nightly", { headers: { authorization: "Bearer s3cret" } }));

  it("runs every nightly job for an authorised call", async () => {
    process.env.CRON_SECRET = "s3cret";
    current.db = await createTestDb();
    const response = await authorised();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      results: NIGHTLY_JOBS.map((job) => ({ name: job.name, removed: 0 })),
    });
  });

  it("the nightly job answers 503 when no database is configured", async () => {
    process.env.CRON_SECRET = "s3cret";
    vi.stubEnv("DATABASE_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await authorised();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "No database is configured" });
    expect(console.error).toHaveBeenCalled();
  });

  it("refuses every call when CRON_SECRET is not set", async () => {
    delete process.env.CRON_SECRET;
    const response = await GET(
      new Request("http://localhost/api/cron/nightly", { headers: { authorization: "Bearer undefined" } }),
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("refuses every call when CRON_SECRET is empty", async () => {
    process.env.CRON_SECRET = "";
    const response = await GET(new Request("http://localhost/api/cron/nightly", { headers: { authorization: "Bearer " } }));
    expect(response.status).toBe(401);
  });

  it("refuses a wrong token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const response = await GET(
      new Request("http://localhost/api/cron/nightly", { headers: { authorization: "Bearer nope" } }),
    );
    expect(response.status).toBe(401);
  });
});
