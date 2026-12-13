import type { DeploymentEnv } from "@/lib/env";

export { isUuid, sessionSecret, signSandboxId, verifySandboxCookie } from "@/lib/signed-id";

/** The dashboard demo's cookie: the visitor's copy id, signed (see lib/signed-id.ts). */
export const DEMO_COOKIE = "dotwell_demo";

export function demoCookieOptions(env: DeploymentEnv) {
  return {
    httpOnly: true,
    secure: env !== "development",
    sameSite: "lax" as const,
    path: "/dashboard",
    maxAge: 86400,
  };
}
