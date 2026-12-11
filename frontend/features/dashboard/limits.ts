import { clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";

/**
 * Hourly limits that keep one visitor from filling the free database. Starting a copy is limited per
 * network; changes, imports and exports per copy.
 */
export const DEMO_LIMITS = {
  start: { action: "dashboard-start", limit: 10, windowSeconds: 3600 },
  change: { action: "dashboard-change", limit: 300, windowSeconds: 3600 },
  import: { action: "dashboard-import", limit: 20, windowSeconds: 3600 },
  export: { action: "dashboard-export", limit: 60, windowSeconds: 3600 },
} as const;

/** The visitor's network, hashed, so the database never stores an address. */
export function visitorKey(headers: Headers, secret: string): string {
  return hashClientKey(networkKey(clientIp(headers)), secret);
}
