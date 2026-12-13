// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as actions from "@/features/booking/actions";
import { signSandboxId } from "@/lib/signed-id";

const { jar } = vi.hoisted(() => ({ jar: { get: vi.fn(), set: vi.fn() } }));

vi.mock("next/headers", () => ({
  cookies: async () => jar,
  headers: async () => new Headers({ "x-forwarded-for": "198.18.0.1" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: vi.fn(),
}));
// The database can't be reached, as when Neon has a bad moment.
vi.mock("@/db/client", () => ({
  getDb: () => {
    throw new Error("connect ECONNREFUSED");
  },
}));

const SECRET = "unit-test-secret";
const COPY_ID = "0193b0c4-7d2e-7a1f-8b3c-2d4e5f607182";
const START = "2026-12-16T15:00:00.000Z";

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
  }
  return data;
};

const week = (prefix: string, from: string, to: string) =>
  Object.fromEntries(
    Array.from({ length: 7 }, (_, d) => [
      [`${prefix}-${d}`, "on"],
      [`${prefix === "works" ? "starts" : "opens"}-${d}`, from],
      [`${prefix === "works" ? "ends" : "closes"}-${d}`, to],
    ]).flat(),
  );

const DETAILS = { name: "Ada Ashby", email: "ada@example.com", phone: "", note: "" };

/** Each action with a form that passes its checks, so only the database stands in the way. */
const VALID: [string, (data: FormData) => Promise<unknown>, Record<string, string | string[]>][] = [
  ["book", (d) => actions.bookAction({ status: "idle" }, d), { serviceId: "1", who: "any", startsAt: START, ...DETAILS }],
  ["change", (d) => actions.changeBookingAction(null, d), { ref: "K7QM4X", who: "any", startsAt: START }],
  ["cancel", (d) => actions.cancelBookingAction(null, d), { ref: "K7QM4X" }],
  ["move", (d) => actions.moveAppointmentAction(null, d), { ref: "K7QM4X", who: "2", startsAt: START }],
  ["staff cancel", (d) => actions.cancelAppointmentAction(null, d), { ref: "K7QM4X" }],
  ["mark", (d) => actions.markAppointmentAction(null, d), { ref: "K7QM4X", to: "done" }],
  [
    "save service",
    (d) => actions.saveServiceAction(null, d),
    { name: "Scalp treatment", category: "Styling", description: "", durationMinutes: "30", priceDollars: "35" },
  ],
  ["hide service", (d) => actions.setServiceHiddenAction(null, d), { id: "3", hidden: "true" }],
  [
    "save stylist",
    (d) => actions.saveStaffAction(null, d),
    { name: "June Park", title: "Stylist", colour: "teal", serviceId: ["1"], ...week("works", "600", "960") },
  ],
  ["stylist active", (d) => actions.setStaffActiveAction(null, d), { id: "2", active: "false" }],
  ["opening hours", (d) => actions.saveOpeningHoursAction(null, d), week("open", "540", "1080")],
  ["closure", (d) => actions.addClosureAction(null, d), { date: "2026-12-22", reason: "Staff training" }],
  ["remove closure", (d) => actions.removeClosureAction(null, d), { id: "1" }],
];

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  jar.get.mockReturnValue({ value: signSandboxId(COPY_ID, SECRET) });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("when the database can't be reached", () => {
  it("opening and resetting the demo say busy and keep the cookie", async () => {
    await expect(actions.openDemoAction()).resolves.toEqual({ status: "busy" });
    await expect(actions.resetDemoAction()).resolves.toEqual({ status: "busy" });
    expect(jar.set).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it.each(VALID)("%s says busy", async (_name, run, fields) => {
    await expect(run(form(fields))).resolves.toEqual({ status: "busy" });
  });
});

describe("without a demo copy", () => {
  it.each(VALID)("%s says the copy has expired", async (_name, run, fields) => {
    jar.get.mockReturnValue(undefined);
    await expect(run(form(fields))).resolves.toEqual({ status: "expired" });
  });
});

describe("a hand-made request", () => {
  it("is refused before the database is asked", async () => {
    const book = (fields: Record<string, string>) =>
      actions.bookAction({ status: "idle" }, form({ serviceId: "1", who: "any", startsAt: START, ...DETAILS, ...fields }));
    await expect(book({ serviceId: "abc" })).resolves.toMatchObject({ status: "invalid", message: "Choose a service and a time." });
    await expect(book({ startsAt: "2026-12-16T15:07:00.000Z" })).resolves.toMatchObject({ status: "invalid" });
    await expect(book({ who: "-1" })).resolves.toMatchObject({ status: "invalid" });
    const long = await actions.bookAction({ status: "idle" }, form({ serviceId: "1", who: "any", startsAt: START, ...DETAILS, name: "x".repeat(61) }));
    expect(long).toEqual({
      status: "invalid",
      message: "Enter your name (2 to 60 characters).",
      field: "name",
      values: { ...DETAILS, name: "x".repeat(61) },
    });
    await expect(actions.changeBookingAction(null, form({ ref: "IIIIII", who: "any", startsAt: START }))).resolves.toMatchObject({
      status: "invalid",
    });
    await expect(actions.markAppointmentAction(null, form({ ref: "K7QM4X", to: "cancelled" }))).resolves.toMatchObject({
      status: "invalid",
    });
    await expect(
      actions.saveServiceAction(null, form({ name: "Scalp", category: "Styling", description: "", durationMinutes: "20", priceDollars: "3" })),
    ).resolves.toEqual({ status: "invalid", message: "Choose a length from 15 minutes to 4 hours.", field: "durationMinutes" });
    await expect(
      actions.saveOpeningHoursAction(null, form({ ...week("open", "540", "1080"), "opens-3": "1200", "closes-3": "1080" })),
    ).resolves.toEqual({ status: "invalid", message: "Make the end time later than the start time.", field: "hours-3" });
    await expect(actions.addClosureAction(null, form({ date: "next week", reason: "" }))).resolves.toEqual({
      status: "invalid",
      message: "Choose a date.",
      field: "date",
    });
    expect(console.error).not.toHaveBeenCalled();
  });
});
