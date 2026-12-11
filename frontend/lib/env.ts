export type DeploymentEnv = "production" | "preview" | "development";

/**
 * Which environment this build or request runs in. It decides whether hidden projects show.
 *
 * Fails closed: only a Vercel preview, local development (`next dev`, `vercel dev`) or a local
 * build with SHOW_HIDDEN_PROJECTS=1 shows hidden projects. Anything unexpected, such as a
 * missing VERCEL_ENV on a production build, counts as production.
 */
export function deploymentEnv(env: Record<string, string | undefined> = process.env): DeploymentEnv {
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview") return env.VERCEL_ENV;
  if (env.VERCEL_ENV === "development" || env.NODE_ENV === "development") return "development";
  if (env.SHOW_HIDDEN_PROJECTS === "1") return "development";
  return "production";
}
