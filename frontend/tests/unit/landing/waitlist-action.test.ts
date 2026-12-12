// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { landingSignups, rateLimits } from "@/db/schema";
import { type WaitlistState, joinWaitlist } from "@/features/landing/actions";
import { emailKey, signupCookie } from "@/features/landing/email-key";
import { LANDING_LIMIT, SIGNUP_COOKIE } from "@/features/landing/limits";
import { WAITLIST_CAPACITY } from "@/features/landing/store";
import { createTestDb } from "../../helpers/test-db";

// One browser's cookie jar, kept between calls the way a browser would keep it.
const { jar, sets, current } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  sets: [] as [string, string, Record<string, unknown>][],
  current: { db: undefined as Db | undefined, broken: false },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => {
      sets.push([name, value, options]);
      jar.set(name, value);
    },
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));
vi.mock("@/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/db/client")>()),
  getDb: () => {
    if (current.broken) throw new Error("connection refused");
    return current.db;
  },
}));

const IDLE: WaitlistState = { status: "idle" };
const MAYA = { firstName: "Maya", email: "maya@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" };
const MAYA_RECEIPT = { firstName: "Maya", emailMasked: "m•••@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  current.db = db;
  current.broken = false;
  jar.clear();
  sets.length = 0;
  vi.stubEnv("SESSION_SECRET", "e2e-only-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("joining the waitlist", () => {
  it("saves a valid sign-up and remembers this browser", async () => {
    expect(await joinWaitlist(IDLE, form(MAYA))).toEqual({ status: "saved", again: false, receipt: MAYA_RECEIPT });
    expect(await db.select().from(landingSignups)).toHaveLength(1);
    const token = signupCookie(emailKey("maya@example.com", "e2e-only-secret"), "e2e-only-secret");
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(sets).toEqual([
      [SIGNUP_COOKIE, token, expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/landing", maxAge: 86_400 })],
    ]);
    expect(SIGNUP_COOKIE).toBe("leavenly_signup");
  });

  it("a fresh browser can't tell whether an email was already on the list", async () => {
    const SAM = { ...MAYA, firstName: "Sam", note: "" };
    // One browser sends the same sign-up twice: what it sees, and every cookie it's given.
    async function twice() {
      jar.clear();
      sets.length = 0;
      const answers = [await joinWaitlist(IDLE, form(SAM)), await joinWaitlist(IDLE, form(SAM))];
      return { answers, cookies: sets.map(([name, value]) => [name, value]) };
    }

    const notListed = await twice();
    db = await createTestDb();
    current.db = db;
    jar.clear();
    await joinWaitlist(IDLE, form(MAYA)); // someone else signs this email up first
    const listed = await twice();

    expect(listed).toEqual(notListed);
    expect(notListed.answers.map((answer) => (answer as { again: boolean }).again)).toEqual([false, true]);
    expect(notListed.cookies).toHaveLength(2);
    expect((await db.select().from(landingSignups)).map((row) => row.firstName)).toEqual(["Maya"]);
  });

  it("the same browser signing up the same email again is told so, with what it sent this time", async () => {
    await joinWaitlist(IDLE, form(MAYA));
    expect(await joinWaitlist(IDLE, form({ ...MAYA, firstName: "Ana", note: "" }))).toEqual({
      status: "saved",
      again: true,
      receipt: { ...MAYA_RECEIPT, firstName: "Ana", note: null },
    });
    expect(await db.select().from(landingSignups)).toHaveLength(1);
  });

  it("a repeat from another browser looks like a first sign-up and adds no row", async () => {
    await joinWaitlist(IDLE, form(MAYA));
    jar.clear();
    expect(await joinWaitlist(IDLE, form({ ...MAYA, firstName: "Sam", note: "" }))).toEqual({
      status: "saved",
      again: false,
      receipt: { ...MAYA_RECEIPT, firstName: "Sam", note: null },
    });
    const rows = await db.select().from(landingSignups);
    expect(rows.map((row) => row.firstName)).toEqual(["Maya"]);
  });

  it("a filled hidden field gets the saved answer and stores nothing", async () => {
    expect(await joinWaitlist(IDLE, form({ ...MAYA, website: "https://spam.example" }))).toEqual({
      status: "saved",
      again: false,
      receipt: MAYA_RECEIPT,
    });
    expect(await db.select().from(landingSignups)).toHaveLength(0);
    expect(sets).toEqual([]);
  });

  it("invalid fields come back as field errors and count nothing", async () => {
    const noEmail = Object.fromEntries(Object.entries(MAYA).filter(([name]) => name !== "email"));
    expect(await joinWaitlist(IDLE, form(noEmail))).toEqual({
      status: "invalid",
      errors: { email: "Enter your email address." },
      values: { ...MAYA, email: "" },
    });
    expect(await db.select().from(rateLimits)).toHaveLength(0);
  });

  it("a refusal hands back what was sent, as far as the form can show it", async () => {
    const data = form({ ...MAYA, firstName: `  ${"M".repeat(70)}`, jar: "toString", bakes: "yearly" });
    data.set("note", new File(["Peak alerts"], "note.txt"));
    expect(await joinWaitlist(IDLE, data)).toEqual({
      status: "invalid",
      errors: expect.any(Object),
      values: { firstName: `  ${"M".repeat(58)}`, email: "maya@example.com", jar: "", bakes: "", note: "" },
    });
  });

  it("the eleventh sign-up from one network in an hour is turned away", async () => {
    expect(LANDING_LIMIT).toEqual({ action: "landing-signup", limit: 10, windowSeconds: 3600 });
    for (let n = 1; n <= 10; n++) {
      expect((await joinWaitlist(IDLE, form({ ...MAYA, email: `maya${n}@example.com` }))).status).toBe("saved");
    }
    const eleventh = await joinWaitlist(IDLE, form({ ...MAYA, email: "maya11@example.com" }));
    expect(eleventh).toEqual({
      status: "limited",
      message: expect.any(String),
      values: { ...MAYA, email: "maya11@example.com" },
    });
    expect((eleventh as { message: string }).message).toMatch(
      /^That's a lot of sign-ups from your network\. Try again in \d+ minutes?\.$/,
    );
    expect(await db.select().from(landingSignups)).toHaveLength(10);
  });

  it.each([
    ["without a secret", () => vi.stubEnv("SESSION_SECRET", "")],
    [
      "with a full table",
      () =>
        db.insert(landingSignups).values(
          Array.from({ length: WAITLIST_CAPACITY }, (_, n) => ({
            firstName: "Filler",
            emailKey: `key-${n}`,
            emailMasked: "f•••@example.com",
            jar: "regular",
            bakes: "monthly",
          })),
        ),
    ],
    [
      "when the database fails",
      () => {
        current.broken = true;
      },
    ],
  ])("the waitlist is closed %s", async (_, breakIt) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await breakIt();
    expect(await joinWaitlist(IDLE, form(MAYA))).toEqual({ status: "closed", values: MAYA });
  });

  it("a database failure is logged once, without the visitor's details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    current.broken = true;
    await joinWaitlist(IDLE, form(MAYA));
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toBe("Landing demo: a sign-up's database call failed");
    expect(JSON.stringify(log.mock.calls)).not.toContain("maya@example.com");
  });
});
