// @vitest-environment node
import { io } from "next/cache";
import { afterEach, expect, it, vi } from "vitest";
import { getDemoContext } from "@/features/booking/demo-session";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: vi.fn() }));

afterEach(() => vi.useRealTimers());

// As the dashboard's: reading the clock before io() would fail a prefetch's prerender.
it("reads the clock only after io() lets it, and has no copy without a cookie", async () => {
  let release!: () => void;
  vi.mocked(io).mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T15:00:00Z"));

  const context = getDemoContext();
  await new Promise((resolve) => setTimeout(resolve, 0));
  vi.setSystemTime(new Date("2026-12-15T15:05:00Z"));
  release();

  const { now, session, db } = await context;
  expect(now).toEqual(new Date("2026-12-15T15:05:00Z"));
  expect(session).toEqual({ state: "none" });
  expect(db).toBeNull();
});
