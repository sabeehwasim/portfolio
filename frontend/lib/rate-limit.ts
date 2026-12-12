import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/** The longest window a limit can count over: the nightly purge removes counts more than a day old. */
const MAX_WINDOW_SECONDS = 86_400;

/**
 * Counts one call for `action` by `clientKey` in a fixed time window and says whether it is allowed.
 * The count is bumped in a single upsert, so parallel requests can't both slip under the limit.
 */
export async function checkRateLimit(
  db: Db,
  opts: { action: string; clientKey: string; limit: number; windowSeconds: number; now?: Date },
): Promise<RateLimitResult> {
  const { action, clientKey, limit, windowSeconds } = opts;
  if (!(windowSeconds > 0 && windowSeconds <= MAX_WINDOW_SECONDS)) {
    throw new RangeError(`A rate-limit window must be more than 0 and at most ${MAX_WINDOW_SECONDS} seconds.`);
  }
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

/**
 * The network an address belongs to, for limits that a visitor shouldn't dodge by switching addresses: an
 * IPv4 address as it is, an IPv6 address as its /64 (one home or phone usually holds a whole /64). An IPv4
 * address carried in IPv6 is unwrapped and a zone index is dropped. Anything else comes back unchanged.
 */
export function networkKey(ip: string): string {
  const address = ip.split("%")[0];
  if (!address.includes(":")) return ip;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped) return mapped[1];
  const hextets = ipv6Hextets(address);
  if (!hextets) return ip;
  return `${hextets
    .slice(0, 4)
    .map((h) => parseInt(h, 16).toString(16))
    .join(":")}::/64`;
}

/** The eight groups of an IPv6 address with "::" expanded, or null if it isn't one. */
function ipv6Hextets(address: string): string[] | null {
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const groups = (half: string) => (half ? half.split(":") : []);
  const head = groups(halves[0]);
  const tail = halves.length === 2 ? groups(halves[1]) : [];
  // A trailing dotted IPv4 part fills the last two groups.
  const last = halves.length === 2 ? tail : head;
  const dotted = last.at(-1)?.split(".");
  if (dotted?.length === 4) {
    const bytes = dotted.map(Number);
    if (bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return null;
    last.splice(-1, 1, ((bytes[0] << 8) | bytes[1]).toString(16), ((bytes[2] << 8) | bytes[3]).toString(16));
  }
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const hextets = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  return hextets.every((h) => /^[0-9a-f]{1,4}$/i.test(h)) ? hextets : null;
}
