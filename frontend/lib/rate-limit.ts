import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/**
 * Counts one call for `action` by `clientKey` in a fixed time window and says whether it is allowed.
 * The count is bumped in a single upsert, so parallel requests can't both slip under the limit.
 */
export async function checkRateLimit(
  db: Db,
  opts: { action: string; clientKey: string; limit: number; windowSeconds: number; now?: Date },
): Promise<RateLimitResult> {
  const { action, clientKey, limit, windowSeconds } = opts;
  const nowMs = (opts.now ?? new Date()).getTime();
  const windowMs = windowSeconds * 1000;
  const startMs = Math.floor(nowMs / windowMs) * windowMs;

  const [row] = await db
    .insert(rateLimits)
    .values({ key: `${action}:${clientKey}`, windowStart: new Date(startMs), count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  const allowed = row.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - row.count),
    retryAfterSeconds: allowed ? 0 : Math.ceil((startMs + windowMs - nowMs) / 1000),
  };
}

/** The caller's IP as Vercel reports it. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** A short keyed hash of the IP, so the database never stores the address itself. */
export function hashClientKey(ip: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${ip}`).digest("hex").slice(0, 32);
}
