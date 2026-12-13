// @vitest-environment node
import { count } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { bookingSandboxes } from "@/db/schema";
import { type ActionResult, openCopy, resetCopy, runInCopy } from "@/features/booking/copies";
import { findLiveSandbox } from "@/features/booking/sandbox";
import { bookingCookieOptions } from "@/features/booking/session";
import { createTestDb } from "../../helpers/test-db";

const NOW = new Date("2026-12-15T17:00:00Z");
const DAY = 86_400_000;
const OK: ActionResult = { status: "ok", message: "Done" };

describe("the booking cookie", () => {
  it("is http-only, scoped to the booking demo, lasts a day, and is secure outside local development", () => {
    expect(bookingCookieOptions("production")).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/booking",
      maxAge: 86400,
    });
    expect(bookingCookieOptions("development").secure).toBe(false);
  });
});

describe("booking copies", () => {
  let db: Db;
  const options = (currentId: string | null = null) => ({ currentId, visitorKey: "visitor-a", now: NOW });
  const copyCount = async () => (await db.select({ n: count() }).from(bookingSandboxes))[0].n;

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
  });

  it("says busy after 10 starts in an hour from one network, counted apart from the dashboard's", async () => {
    for (let i = 0; i < 10; i++) expect((await openCopy(db, options())).status).toBe("ready");
    expect(await openCopy(db, options())).toEqual({ status: "busy" });
    expect((await openCopy(db, { ...options(), visitorKey: "visitor-b" })).status).toBe("ready");
  });

  it("says busy when storage is full", async () => {
    expect(await openCopy(db, { ...options(), storage: { maxBytes: 1, maxCopies: 2000 } })).toEqual({ status: "busy" });
    expect(await copyCount()).toBe(0);
  });

  it("resets by deleting the old copy and making a new one, and keeps it when refused", async () => {
    const first = await openCopy(db, options());
    if (first.status !== "ready") throw new Error("expected a copy");
    const second = await resetCopy(db, options(first.sandboxId));
    if (second.status !== "ready") throw new Error("expected a new copy");
    expect(await findLiveSandbox(db, first.sandboxId, NOW)).toBeNull();
    const full = { maxBytes: 1, maxCopies: 2000 };
    expect(await resetCopy(db, { ...options(second.sandboxId), storage: full })).toEqual({ status: "busy" });
    expect(await findLiveSandbox(db, second.sandboxId, NOW)).not.toBeNull();
  });

  it("runs a change only on a live copy", async () => {
    const change = vi.fn(async () => OK);
    const live = await openCopy(db, options());
    if (live.status !== "ready") throw new Error("expected a copy");
    expect(await runInCopy(db, { sandboxId: null, now: NOW, limit: "change" }, change)).toEqual({ status: "expired" });
    const tomorrow = new Date(NOW.getTime() + DAY);
    expect(await runInCopy(db, { sandboxId: live.sandboxId, now: tomorrow, limit: "change" }, change)).toEqual({
      status: "expired",
    });
    expect(change).not.toHaveBeenCalled();
    expect(await runInCopy(db, { sandboxId: live.sandboxId, now: NOW, limit: "change" }, change)).toEqual(OK);
    expect(change).toHaveBeenCalledWith(live.sandboxId);
  });

  it("says busy after 300 changes or 60 calendar files in an hour on one copy", async () => {
    const copy = await openCopy(db, options());
    if (copy.status !== "ready") throw new Error("expected a copy");
    const run = (limit: "change" | "calendar") => runInCopy(db, { sandboxId: copy.sandboxId, now: NOW, limit }, async () => OK);
    for (let i = 0; i < 60; i++) expect((await run("calendar")).status).toBe("ok");
    expect(await run("calendar")).toEqual({ status: "busy" });
    for (let i = 0; i < 300; i++) expect((await run("change")).status).toBe("ok");
    expect(await run("change")).toEqual({ status: "busy" });
  });
});
