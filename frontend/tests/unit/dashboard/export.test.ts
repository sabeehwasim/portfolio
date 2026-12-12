// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUSY_MESSAGE } from "@/features/dashboard/copy";
import { csvDownload } from "@/features/dashboard/export";
import { signSandboxId } from "@/features/dashboard/session";

const { jar } = vi.hoisted(() => ({ jar: { get: vi.fn() } }));

vi.mock("next/headers", () => ({ cookies: async () => jar }));
// The database can't be reached, as when Neon has a bad moment.
vi.mock("@/db/client", () => ({
  getDb: () => {
    throw new Error("connect ECONNREFUSED");
  },
}));

const SECRET = "unit-test-secret";

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  jar.get.mockReturnValue({ value: signSandboxId("0193b0c4-7d2e-7a1f-8b3c-2d4e5f607182", SECRET) });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a CSV export", () => {
  it("that can't reach the database answers with the busy message, not an error page", async () => {
    const response = await csvDownload("orders", async () => "never built");

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe(BUSY_MESSAGE);
    expect(console.error).toHaveBeenCalled();
  });
});
