// @vitest-environment node
import { count } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { sandboxes } from "@/db/schema";
import { type ActionResult, openCopy, resetCopy, runInCopy } from "@/features/dashboard/copies";
import { visitorKey } from "@/features/dashboard/limits";
import { findLiveSandbox } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-11T17:00:00Z");
const DAY = 86_400_000;
const OK: ActionResult = { status: "ok", message: "Done" };

describe("visitorKey", () => {
  const key = (ip: string) => visitorKey(new Headers({ "x-forwarded-for": ip }), "secret");

  it("keys visitors on one IPv6 /64 together", () => {
    expect(key("2001:db8:abcd:12::1")).toBe(key("2001:db8:abcd:12::2"));
    expect(key("2001:db8:abcd:12::1")).not.toBe(key("2001:db8:abcd:13::1"));
  });
});

describe("demo copies", () => {
  let db: Db;
  const options = (currentId: string | null = null) => ({ currentId, visitorKey: "visitor-a", now: NOW });
  const copyCount = async () => (await db.select({ n: count() }).from(sandboxes))[0].n;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("reuses a live copy without counting a start", async () => {
    const first = await openCopy(db, options());
    if (first.status !== "ready") throw new Error("expected a copy");
    for (let i = 0; i < 10; i++) {
      expect(await openCopy(db, options(first.sandboxId))).toEqual({ status: "ready", sandboxId: first.sandboxId });
    }
    expect(await copyCount()).toBe(1);
    // Had the 10 reuses counted, this would be start 12 of 10.
    expect((await openCopy(db, options())).status).toBe("ready");
  });

  it("says busy after 10 starts in an hour from one network", async () => {
    for (let i = 0; i < 10; i++) expect((await openCopy(db, options())).status).toBe("ready");
    expect(await openCopy(db, options())).toEqual({ status: "busy" });
    expect((await openCopy(db, { ...options(), visitorKey: "visitor-b" })).status).toBe("ready");
  });

  it("says busy when storage is full", async () => {
    expect(await openCopy(db, { ...options(), storage: { maxBytes: 1, maxCopies: 2000 } })).toEqual({ status: "busy" });
    expect(await copyCount()).toBe(0);
  });

  it("resets by deleting the old copy and making a new one", async () => {
    const first = await openCopy(db, options());
    if (first.status !== "ready") throw new Error("expected a copy");
    const second = await resetCopy(db, options(first.sandboxId));
    if (second.status !== "ready") throw new Error("expected a new copy");
    expect(second.sandboxId).not.toBe(first.sandboxId);
    expect(await findLiveSandbox(db, first.sandboxId, NOW)).toBeNull();
    expect(await copyCount()).toBe(1);
  });

  it("keeps the old copy when a reset is refused", async () => {
    const first = await openCopy(db, options());
    if (first.status !== "ready") throw new Error("expected a copy");
    for (let i = 0; i < 9; i++) await openCopy(db, options());
    expect(await resetCopy(db, options(first.sandboxId))).toEqual({ status: "busy" });
    expect(await findLiveSandbox(db, first.sandboxId, NOW)).not.toBeNull();
  });

  it("a reset refused by the copy cap keeps the visitor's old copy", async () => {
    const mine = await openCopy(db, options());
    const theirs = await openCopy(db, { ...options(), visitorKey: "visitor-b" });
    if (mine.status !== "ready" || theirs.status !== "ready") throw new Error("expected copies");
    const full = { maxBytes: Number.MAX_SAFE_INTEGER, maxCopies: 0 };

    expect(await resetCopy(db, { ...options(mine.sandboxId), storage: full })).toEqual({ status: "busy" });
    expect(await findLiveSandbox(db, mine.sandboxId, NOW)).not.toBeNull();
    expect(await copyCount()).toBe(2);
  });

  it("a reset at the copy cap makes room for itself", async () => {
    const mine = await openCopy(db, options());
    if (mine.status !== "ready") throw new Error("expected a copy");
    const full = { maxBytes: Number.MAX_SAFE_INTEGER, maxCopies: 0 };

    const fresh = await resetCopy(db, { ...options(mine.sandboxId), storage: full });
    expect(fresh.status).toBe("ready");
    expect(await findLiveSandbox(db, mine.sandboxId, NOW)).toBeNull();
    expect(await copyCount()).toBe(1);
  });

  it("runs a change only on a live copy", async () => {
    const change = vi.fn(async () => OK);
    const live = await openCopy(db, options());
    const doomed = await openCopy(db, options());
    if (live.status !== "ready" || doomed.status !== "ready") throw new Error("expected copies");
    await resetCopy(db, options(doomed.sandboxId)); // deletes it

    expect(await runInCopy(db, { sandboxId: null, now: NOW, limit: "change" }, change)).toEqual({ status: "expired" });
    expect(await runInCopy(db, { sandboxId: doomed.sandboxId, now: NOW, limit: "change" }, change)).toEqual({
      status: "expired",
    });
    const tomorrow = new Date(NOW.getTime() + DAY);
    expect(await runInCopy(db, { sandboxId: live.sandboxId, now: tomorrow, limit: "change" }, change)).toEqual({
      status: "expired",
    });
    expect(change).not.toHaveBeenCalled();

    expect(await runInCopy(db, { sandboxId: live.sandboxId, now: NOW, limit: "change" }, change)).toEqual(OK);
    expect(change).toHaveBeenCalledWith(live.sandboxId);
  });

  describe("limits on one copy", () => {
    let sandboxId: string;
    const run = (limit: "change" | "import" | "export") =>
      runInCopy(db, { sandboxId, now: NOW, limit }, async () => OK);

    beforeEach(async () => {
      const copy = await openCopy(db, options());
      if (copy.status !== "ready") throw new Error("expected a copy");
      sandboxId = copy.sandboxId;
    });

    it("says busy after 300 changes in an hour on one copy", async () => {
      for (let i = 0; i < 300; i++) expect((await run("change")).status).toBe("ok");
      expect(await run("change")).toEqual({ status: "busy" });
    });

    it("says busy after 20 imports in an hour, while changes and exports still run", async () => {
      for (let i = 0; i < 20; i++) expect((await run("import")).status).toBe("ok");
      expect(await run("import")).toEqual({ status: "busy" });
      expect(await run("change")).toEqual(OK);
      expect(await run("export")).toEqual(OK);
    });

    it("says busy after 60 exports in an hour on one copy", async () => {
      for (let i = 0; i < 60; i++) expect((await run("export")).status).toBe("ok");
      expect(await run("export")).toEqual({ status: "busy" });
    });
  });
});
