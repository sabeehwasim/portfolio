// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { FORMS_VARIABLES } from "@/features/forms/config";
import { clearFormsSheet } from "@/features/forms/nightly";

const { sheet } = vi.hoisted(() => ({
  sheet: { appendRow: vi.fn(), ensureHeader: vi.fn(), clearRows: vi.fn() },
}));
vi.mock("@/features/forms/google", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/forms/google")>()),
  createSheetsClient: () => sheet,
}));

const NOW = new Date("2026-12-13T03:00:00Z");
// The job never touches the database: the sheet is the only thing it clears.
const NO_DB = {} as Db;

beforeEach(() => {
  sheet.clearRows.mockReset();
  for (const name of FORMS_VARIABLES) vi.stubEnv(name, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("clear-forms-sheet", () => {
  it("clear-forms-sheet counts 0 unless live, and clears through the client when live", async () => {
    expect(clearFormsSheet.name).toBe("clear-forms-sheet");

    // Production while the project is hidden and nothing is set: the cron still runs, and the job mustn't throw.
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await clearFormsSheet.run(NO_DB, NOW)).toBe(0);
    // Test mode: its stand-in lives in the server's own memory, not here.
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await clearFormsSheet.run(NO_DB, NOW)).toBe(0);
    // Half set up: closed.
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "returns-bot@dotwell-demo.iam.gserviceaccount.com");
    expect(await clearFormsSheet.run(NO_DB, NOW)).toBe(0);
    expect(sheet.clearRows).not.toHaveBeenCalled();

    vi.stubEnv("GOOGLE_PRIVATE_KEY", "-----BEGIN PRIVATE KEY-----\\nMIIBVQ\\n-----END PRIVATE KEY-----\\n");
    vi.stubEnv("FORMS_SHEET_ID", "1a2B3c4D5e6F7g8H9i0J");
    vi.stubEnv("FORMS_ALERT_WEBHOOK_URL", "https://discord.com/api/webhooks/1234567890/hook-secret-value");
    sheet.clearRows.mockResolvedValue(37);
    expect(await clearFormsSheet.run(NO_DB, NOW)).toBe(37);
    expect(sheet.clearRows).toHaveBeenCalledTimes(1);
  });
});
