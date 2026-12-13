import { clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";

/**
 * Hourly limits that keep one visitor from filling the free database. Starting a copy is limited per network;
 * changes and calendar files per copy. Counted apart from the dashboard's.
 */
export const BOOKING_LIMITS = {
  start: { action: "booking-start", limit: 10, windowSeconds: 3600 },
  change: { action: "booking-change", limit: 300, windowSeconds: 3600 },
  calendar: { action: "booking-calendar", limit: 60, windowSeconds: 3600 },
} as const;

/** The visitor's network, hashed, so the database never stores an address. */
export function visitorKey(headers: Headers, secret: string): string {
  return hashClientKey(networkKey(clientIp(headers)), secret);
}
