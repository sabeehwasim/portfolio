// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { checkRateLimit, clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";
import { createTestDb } from "../helpers/test-db";

// 15 seconds into a 60-second window (UTC minutes are multiples of 60 s since the epoch).
const NOW = new Date("2026-12-11T10:00:15Z");
const NEXT_WINDOW = new Date("2026-12-11T10:01:00Z");

describe("checkRateLimit", () => {
  let db: Db;
  const opts = { action: "send-form", clientKey: "client-a", limit: 3, windowSeconds: 60, now: NOW };

  beforeEach(async () => {
    db = await createTestDb();
  });

  it.each([0, -60, 86_401, Number.NaN])("checkRateLimit refuses a window of %s seconds", async (windowSeconds) => {
    await expect(checkRateLimit(db, { ...opts, windowSeconds })).rejects.toThrow(
      "A rate-limit window must be more than 0 and at most 86400 seconds.",
    );
  });

  it("accepts a window of a whole day, the longest the nightly purge keeps", async () => {
    expect((await checkRateLimit(db, { ...opts, windowSeconds: 86_400 })).allowed).toBe(true);
  });

  it("allows calls up to the limit, counting down what remains", async () => {
    expect(await checkRateLimit(db, opts)).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
    expect(await checkRateLimit(db, opts)).toEqual({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
    expect(await checkRateLimit(db, opts)).toEqual({ allowed: true, remaining: 0, retryAfterSeconds: 0 });
  });

  it("blocks the call after the limit until the window ends", async () => {
    for (let i = 0; i < 3; i++) await checkRateLimit(db, opts);
    expect(await checkRateLimit(db, opts)).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 45 });
  });

  it("counts each action and each client separately", async () => {
    for (let i = 0; i < 3; i++) await checkRateLimit(db, opts);
    expect((await checkRateLimit(db, { ...opts, action: "upload" })).allowed).toBe(true);
    expect((await checkRateLimit(db, { ...opts, clientKey: "client-b" })).allowed).toBe(true);
  });

  it("starts fresh in the next window", async () => {
    for (let i = 0; i < 4; i++) await checkRateLimit(db, opts);
    expect(await checkRateLimit(db, { ...opts, now: NEXT_WINDOW })).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0,
    });
  });
});

describe("clientIp", () => {
  it("takes the first address from x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIp(new Headers({ "x-real-ip": " 9.9.9.9 " }))).toBe("9.9.9.9");
  });

  it("returns 'unknown' when neither header is present", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("hashClientKey", () => {
  it("is stable, 32 hex characters, and does not contain the IP", () => {
    const key = hashClientKey("1.2.3.4", "secret-one");
    expect(key).toBe(hashClientKey("1.2.3.4", "secret-one"));
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(key).not.toContain("1.2.3.4");
  });

  it("changes with the secret", () => {
    expect(hashClientKey("1.2.3.4", "secret-one")).not.toBe(hashClientKey("1.2.3.4", "secret-two"));
  });
});

describe("networkKey", () => {
  it("keeps an IPv4 address as it is", () => {
    expect(networkKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("groups an IPv6 address by its /64, however it is written", () => {
    expect(networkKey("2001:db8:abcd:12:1:2:3:4")).toBe("2001:db8:abcd:12::/64");
    expect(networkKey("2001:DB8:ABCD:0012::99")).toBe("2001:db8:abcd:12::/64");
    expect(networkKey("2001:db8:abcd:13::1")).toBe("2001:db8:abcd:13::/64");
  });

  it("unwraps an IPv4 address carried in IPv6 and drops a zone", () => {
    expect(networkKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkKey("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("leaves anything else alone", () => {
    expect(networkKey("unknown")).toBe("unknown");
  });
});
