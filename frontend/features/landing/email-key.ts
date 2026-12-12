import { createHmac } from "node:crypto";

/**
 * A keyed hash of the address, however it was typed: the waitlist can spot a repeat sign-up without keeping the
 * address itself, and without the secret the hash can't be matched against a list of addresses.
 */
export function emailKey(email: string, secret: string): string {
  return createHmac("sha256", secret).update(email.trim().toLowerCase()).digest("hex");
}

/**
 * What a browser keeps after sending a sign-up, made from the email's key: the next sign-up of that email from the
 * same browser can be recognised, while the value names nobody and leads to no stored row.
 */
export function signupCookie(key: string, secret: string): string {
  return createHmac("sha256", secret).update(`signup-cookie:${key}`).digest("hex").slice(0, 32);
}
