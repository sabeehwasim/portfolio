// @vitest-environment node
import { describe, expect, it } from "vitest";
import { requireDatabaseUrl } from "../../scripts/database-url.mjs";

const PLAIN = "DATABASE_URL is not set. Run `vercel env pull frontend/.env.local` or set it.";

describe("npm run db:migrate", () => {
  it("db:migrate without DATABASE_URL says so plainly", () => {
    expect(() => requireDatabaseUrl({})).toThrow(PLAIN);
    expect(() => requireDatabaseUrl({ DATABASE_URL: "" })).toThrow(PLAIN);
    expect(() => requireDatabaseUrl({ DATABASE_URL: "   " })).toThrow(PLAIN);
  });

  it("goes on with the URL that is set", () => {
    expect(requireDatabaseUrl({ DATABASE_URL: "postgres://user:pw@example.test/db" })).toBe(
      "postgres://user:pw@example.test/db",
    );
  });
});
