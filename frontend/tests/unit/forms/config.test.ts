// @vitest-environment node
import { describe, expect, it } from "vitest";
import { FORMS_VARIABLES, formsMode, readPrivateKey } from "@/features/forms/config";

const ALL: Record<string, string> = {
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "returns@dotwell-demo.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nMIIBVQIBADANBgkqhkiG9w0BAQEFAASC\\n-----END PRIVATE KEY-----\\n",
  FORMS_SHEET_ID: "sheet-123",
  FORMS_SHEET_TAB: "Dotwell returns",
  FORMS_ALERT_WEBHOOK_URL: "https://discord.com/api/webhooks/1/abc",
};
const REQUIRED = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY", "FORMS_SHEET_ID", "FORMS_ALERT_WEBHOOK_URL"];
const KEY = "-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBgkqhkiG9w0BAQEFAASC\n-----END PRIVATE KEY-----\n";

const without = (...names: string[]) =>
  Object.fromEntries(Object.entries(ALL).filter(([name]) => !names.includes(name)));

describe("formsMode", () => {
  it("reads five variables", () => {
    expect(FORMS_VARIABLES).toEqual([
      "GOOGLE_SERVICE_ACCOUNT_EMAIL",
      "GOOGLE_PRIVATE_KEY",
      "FORMS_SHEET_ID",
      "FORMS_SHEET_TAB",
      "FORMS_ALERT_WEBHOOK_URL",
    ]);
  });

  it("is live with all five, test with none outside production, closed otherwise, and names only what's missing", () => {
    expect(formsMode(ALL, "production")).toEqual({
      mode: "live",
      google: { email: ALL.GOOGLE_SERVICE_ACCOUNT_EMAIL, privateKey: KEY, sheetId: "sheet-123", tab: "Dotwell returns" },
      webhook: ALL.FORMS_ALERT_WEBHOOK_URL,
    });
    // The tab has a default, so four are enough.
    expect(formsMode(without("FORMS_SHEET_TAB"), "preview")).toMatchObject({ mode: "live", google: { tab: "Returns" } });
    expect(formsMode({}, "preview")).toEqual({ mode: "test" });
    expect(formsMode({}, "development")).toEqual({ mode: "test" });
    expect(formsMode(without("GOOGLE_PRIVATE_KEY", "FORMS_ALERT_WEBHOOK_URL"), "preview")).toEqual({
      mode: "closed",
      missing: ["GOOGLE_PRIVATE_KEY", "FORMS_ALERT_WEBHOOK_URL"],
    });
    expect(formsMode({ FORMS_SHEET_TAB: "Returns" }, "development")).toEqual({ mode: "closed", missing: REQUIRED });
    expect(formsMode({ ...ALL, GOOGLE_PRIVATE_KEY: "   " }, "production")).toEqual({
      mode: "closed",
      missing: ["GOOGLE_PRIVATE_KEY"],
    });
  });

  it("is closed in production with none set", () => {
    expect(formsMode({}, "production")).toEqual({ mode: "closed", missing: REQUIRED });
  });

  it("works out where it runs when it isn't told", () => {
    expect(formsMode({ VERCEL_ENV: "production" })).toEqual({ mode: "closed", missing: REQUIRED });
    expect(formsMode({ VERCEL_ENV: "preview" })).toEqual({ mode: "test" });
    // Nothing to go on counts as production.
    expect(formsMode({})).toEqual({ mode: "closed", missing: REQUIRED });
  });
});

describe("readPrivateKey", () => {
  it("restores a key however it was pasted", () => {
    for (const pasted of [
      ALL.GOOGLE_PRIVATE_KEY,
      KEY,
      KEY.replace(/\n/g, "\r\n"),
      `"${ALL.GOOGLE_PRIVATE_KEY}"`,
      ` '${KEY}' `,
      KEY.replace(/\n/g, " "),
    ]) {
      expect(readPrivateKey(pasted)).toBe(KEY);
    }
  });

  it("wraps a long key at 64 characters", () => {
    const body = "A".repeat(100);
    expect(readPrivateKey(`-----BEGIN PRIVATE KEY-----${body}-----END PRIVATE KEY-----`)).toBe(
      `-----BEGIN PRIVATE KEY-----\n${"A".repeat(64)}\n${"A".repeat(36)}\n-----END PRIVATE KEY-----\n`,
    );
  });

  it("leaves something that isn't a key as it is, for the sign-in to refuse", () => {
    expect(readPrivateKey("  not a key  ")).toBe("not a key");
  });
});
