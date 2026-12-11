export type DeploymentEnv = "production" | "preview" | "development";

/** Which Vercel environment this build or request runs in. Local runs count as development. */
export function deploymentEnv(env: Record<string, string | undefined> = process.env): DeploymentEnv {
  const value = env.VERCEL_ENV;
  return value === "production" || value === "preview" ? value : "development";
}
