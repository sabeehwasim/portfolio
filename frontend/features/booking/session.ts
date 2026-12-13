import type { DeploymentEnv } from "@/lib/env";

/** The booking demo's cookie: the visitor's copy id, signed (see lib/signed-id.ts). */
export const BOOKING_COOKIE = "fernlow_demo";

export function bookingCookieOptions(env: DeploymentEnv) {
  return {
    httpOnly: true,
    secure: env !== "development",
    sameSite: "lax" as const,
    path: "/booking",
    maxAge: 86400,
  };
}
