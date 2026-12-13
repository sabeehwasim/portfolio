// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// drizzle-kit runs from frontend/, where `vercel env pull frontend/.env.local` writes the settings.
const PULLED_URL = "postgres://user:pw@example.test/db";

describe("drizzle.config", () => {
  let dir: string;
  let cwd: string;
  let saved: { DATABASE_URL?: string; VERCEL_ENV?: string };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "drizzle-config-"));
    cwd = process.cwd();
    saved = { DATABASE_URL: process.env.DATABASE_URL, VERCEL_ENV: process.env.VERCEL_ENV };
    delete process.env.DATABASE_URL;
    process.chdir(dir);
    vi.resetModules();
  });

  afterEach(() => {
    process.chdir(cwd);
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });

  const configuredUrl = async () => {
    const { default: config } = await import("@/drizzle.config");
    return (config as { dbCredentials: { url: string } }).dbCredentials.url;
  };

  it("reads DATABASE_URL from .env.local, where `vercel env pull` writes it", async () => {
    writeFileSync(join(dir, ".env.local"), `VERCEL_ENV="development"\nDATABASE_URL="${PULLED_URL}"\n`);
    expect(await configuredUrl()).toBe(PULLED_URL);
  });

  it("prefers a DATABASE_URL that is already set", async () => {
    writeFileSync(join(dir, ".env.local"), `DATABASE_URL="${PULLED_URL}"\n`);
    process.env.DATABASE_URL = "postgres://explicit.test/db";
    expect(await configuredUrl()).toBe("postgres://explicit.test/db");
  });

  it("manages the site and dashboard schemas, so their migrations are generated", async () => {
    const { default: config } = await import("@/drizzle.config");
    expect((config as { schemaFilter: string[] }).schemaFilter).toEqual(["site", "dashboard", "booking"]);
  });

  it("still loads with no database settings, so `db:generate` works offline", async () => {
    expect(await configuredUrl()).toBe("");
  });
});
