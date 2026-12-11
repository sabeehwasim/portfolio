// @vitest-environment node
import { io } from "next/cache";
import { afterEach, expect, it, vi } from "vitest";
import { getDemoContext } from "@/features/dashboard/demo-session";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: vi.fn() }));

afterEach(() => vi.useRealTimers());

// With partial prefetching, cookies() can resolve while a prefetch prerenders the page. Reading the clock right
// after it then fails that prerender ("unstable value `new Date()`"); io() is what stops the prerender first.
it("reads the clock only after io() lets it", async () => {
  let release!: () => void;
  vi.mocked(io).mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T15:00:00Z"));

  const context = getDemoContext();
  await new Promise((resolve) => setTimeout(resolve, 0));
  vi.setSystemTime(new Date("2026-12-11T15:05:00Z"));
  release();

  expect(io).toHaveBeenCalledOnce();
  expect((await context).now).toEqual(new Date("2026-12-11T15:05:00Z"));
});
