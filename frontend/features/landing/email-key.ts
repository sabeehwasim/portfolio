import { createHmac } from "node:crypto";

/**
 * A keyed hash of the address, however it was typed: the waitlist can spot a repeat sign-up without keeping the
 * address itself, and without the secret the hash can't be matched against a list of addresses.
 */
export function emailKey(email: string, secret: string): string {
  return createHmac("sha256", secret).update(email.trim().toLowerCase()).digest("hex");
}
