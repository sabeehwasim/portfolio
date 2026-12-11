// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyImportAction,
  openDemoAction,
  previewImportAction,
  resetDemoAction,
  setStatusAction,
} from "@/features/dashboard/actions";
import { signSandboxId } from "@/features/dashboard/session";

const { jar } = vi.hoisted(() => ({ jar: { get: vi.fn(), set: vi.fn() } }));

vi.mock("next/headers", () => ({
  cookies: async () => jar,
  headers: async () => new Headers({ "x-forwarded-for": "198.18.0.1" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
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
  it("opening the demo says busy, keeps the cookie and logs the failure", async () => {
    await expect(openDemoAction()).resolves.toEqual({ status: "busy" });
    expect(jar.set).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it("a reset says busy", async () => {
    await expect(resetDemoAction()).resolves.toEqual({ status: "busy" });
    expect(jar.set).not.toHaveBeenCalled();
  });

  it("a change says busy", async () => {
    const form = new FormData();
    form.set("orderId", "7");
    form.set("status", "packed");
    await expect(setStatusAction(null, form)).resolves.toEqual({ status: "busy" });
  });

  it("an import preview says busy", async () => {
    const form = new FormData();
    form.set("file", new File(["sku,stock\nDW-001,12\n"], "stock.csv", { type: "text/csv" }));
    await expect(previewImportAction({ status: "idle" }, form)).resolves.toEqual({ status: "busy" });
  });

  it("applying an import says busy", async () => {
    const form = new FormData();
    form.set("csv", "sku,stock\nDW-001,12\n");
    form.set("fileName", "stock.csv");
    await expect(applyImportAction({ status: "idle" }, form)).resolves.toEqual({ status: "busy" });
  });
});
