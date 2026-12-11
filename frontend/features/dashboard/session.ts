import { createHmac, timingSafeEqual } from "node:crypto";
import type { DeploymentEnv } from "@/lib/env";

/**
 * A visitor's demo copy is remembered in one cookie: the copy's id and an HMAC of it, so nobody can point
 * the cookie at someone else's copy. There are no accounts; losing the cookie just means a new copy.
 */
export const DEMO_COOKIE = "dotwell_demo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

function mac(id: string, secret: string): string {
  return createHmac("sha256", secret).update(id).digest("base64url");
}

export function signSandboxId(id: string, secret: string): string {
  return `${id}.${mac(id, secret)}`;
}

/** The copy id in a demo cookie, or null unless the cookie is exactly one we signed. */
export function verifySandboxCookie(value: string | undefined, secret: string): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const id = value.slice(0, dot);
  if (!isUuid(id)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(mac(id, secret));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

export function demoCookieOptions(env: DeploymentEnv) {
  return {
    httpOnly: true,
    secure: env !== "development",
    sameSite: "lax" as const,
    path: "/dashboard",
    maxAge: 86400,
  };
}

/** The secret that signs demo cookies and keys the demo's limits. */
export function sessionSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return secret;
}
