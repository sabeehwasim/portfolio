// `npm run db:migrate`: applies the migrations in db/migrations to DATABASE_URL, read from the environment or
// from .env.local (where `vercel env pull frontend/.env.local` writes it), as drizzle.config.ts reads it.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { requireDatabaseUrl } from "./database-url.mjs";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
try {
  requireDatabaseUrl(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
// npm puts node_modules/.bin on the PATH; the shell finds drizzle-kit's Windows wrapper too.
const run = spawnSync("drizzle-kit", ["migrate"], { stdio: "inherit", shell: true });
process.exit(run.status ?? 1);
