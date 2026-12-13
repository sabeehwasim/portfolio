// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as actions from "@/features/booking/actions";
import { EMAILS_FULL_MESSAGE, FULL_MESSAGE, SAME_TIME_MESSAGE } from "@/features/booking/copy";
import * as mutations from "@/features/booking/mutations";
import { signSandboxId } from "@/lib/signed-id";

// What each action tells the visitor for each answer the database work can give. The work itself is tested in
// mutations.test.ts; here it is stubbed, with a live copy and no limit in the way.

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
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/features/booking/copies", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/booking/copies")>()),
  runInCopy: (_db: unknown, { sandboxId }: { sandboxId: string }, change: (id: string) => Promise<unknown>) =>
    change(sandboxId),
}));
vi.mock("@/features/booking/mutations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/booking/mutations")>()),
  bookAppointment: vi.fn(),
  changeAppointment: vi.fn(),
  cancelAppointment: vi.fn(),
}));

const SECRET = "unit-test-secret";
const COPY_ID = "0193b0c4-7d2e-7a1f-8b3c-2d4e5f607182";
const START = "2026-12-16T15:00:00.000Z";
const DETAILS = { name: "Ada Ashby", email: "ada@example.com", phone: "", note: "" };

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  jar.get.mockReturnValue({ value: signSandboxId(COPY_ID, SECRET) });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("what the visitor is told", () => {
  it("a full copy names the limit it reached", async () => {
    const book = () =>
      actions.bookAction({ status: "idle" }, form({ serviceId: "1", who: "any", startsAt: START, ...DETAILS }));
    vi.mocked(mutations.bookAppointment).mockResolvedValue({ status: "full", limit: "bookings" });
    await expect(book()).resolves.toMatchObject({ status: "full", message: FULL_MESSAGE });
    vi.mocked(mutations.bookAppointment).mockResolvedValue({ status: "full", limit: "emails" });
    await expect(book()).resolves.toMatchObject({ status: "full", message: EMAILS_FULL_MESSAGE });

    vi.mocked(mutations.changeAppointment).mockResolvedValue({ status: "full" });
    await expect(actions.changeBookingAction(null, form({ ref: "K7QM4X", who: "any", startsAt: START }))).resolves.toEqual({
      status: "invalid",
      message: EMAILS_FULL_MESSAGE,
    });
    await expect(actions.moveAppointmentAction(null, form({ ref: "K7QM4X", who: "2", startsAt: START }))).resolves.toEqual({
      status: "invalid",
      message: EMAILS_FULL_MESSAGE,
    });
    vi.mocked(mutations.cancelAppointment).mockResolvedValue({ status: "full" });
    await expect(actions.cancelBookingAction(null, form({ ref: "K7QM4X" }))).resolves.toEqual({
      status: "invalid",
      message: EMAILS_FULL_MESSAGE,
    });
    await expect(actions.cancelAppointmentAction(null, form({ ref: "K7QM4X" }))).resolves.toEqual({
      status: "invalid",
      message: EMAILS_FULL_MESSAGE,
    });
  });

  it("a change to the time it already has says so", async () => {
    vi.mocked(mutations.changeAppointment).mockResolvedValue({ status: "same" });
    await expect(actions.changeBookingAction(null, form({ ref: "K7QM4X", who: "any", startsAt: START }))).resolves.toEqual({
      status: "invalid",
      message: SAME_TIME_MESSAGE,
    });
    await expect(actions.moveAppointmentAction(null, form({ ref: "K7QM4X", who: "2", startsAt: START }))).resolves.toEqual({
      status: "invalid",
      message: SAME_TIME_MESSAGE,
    });
  });
});
