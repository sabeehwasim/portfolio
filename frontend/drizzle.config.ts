import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// `vercel env pull frontend/.env.local` writes DATABASE_URL to .env.local, and drizzle-kit
// doesn't read .env files itself. A DATABASE_URL that is already set wins.
if (!process.env.DATABASE_URL && existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  schemaFilter: ["site", "dashboard", "booking"],
  // Empty is fine for `db:generate`, which works offline; `db:migrate` needs the real URL.
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
