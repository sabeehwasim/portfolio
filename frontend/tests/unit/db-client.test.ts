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

  // End-to-end runs set DATABASE_URL=memory://; instrumentation.ts starts the database
  // before the server takes requests, and every server bundle must reach the same one.
  it("uses the in-memory database for memory://, and says when it isn't running", async () => {
    process.env.DATABASE_URL = "memory://";
    const { getDb } = await import("@/db/client");
    expect(() => getDb()).toThrow("The in-memory database is not running");
    const { startMemoryDb } = await import("@/db/memory");
    await startMemoryDb();
    const db = getDb();
    expect(db).toBe(globalThis.__memoryDb);
    // Migrated and reachable: the dashboard tables exist and start empty.
    const { sandboxes } = await import("@/db/schema");
    expect(await db.select().from(sandboxes)).toEqual([]);
  });

  it("says plainly when DATABASE_URL is missing", async () => {
    const { getDb } = await import("@/db/client");
    expect(() => getDb()).toThrow("DATABASE_URL is not set");
  });
});
