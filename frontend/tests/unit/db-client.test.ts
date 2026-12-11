// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("getDb", () => {
  let saved: string | undefined;

  beforeEach(() => {
    saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    vi.resetModules();
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = saved;
  });

  it("can be imported without a database configured", async () => {
    await expect(import("@/db/client")).resolves.toHaveProperty("getDb");
  });

  it("says plainly when DATABASE_URL is missing", async () => {
    const { getDb } = await import("@/db/client");
    expect(() => getDb()).toThrow("DATABASE_URL is not set");
  });
});
