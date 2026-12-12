// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { GoogleConfig } from "@/features/forms/google";
import { sheetsClient } from "@/features/forms/sheets";

const CONFIG: GoogleConfig = {
  email: "returns-bot@dotwell-demo.iam.gserviceaccount.com",
  privateKey: "-----BEGIN PRIVATE KEY-----\nMIIBVQ\n-----END PRIVATE KEY-----\n",
  sheetId: "1a2B3c4D5e6F7g8H9i0J",
  tab: "Returns",
};

describe("sheetsClient", () => {
  it("keeps one client for the server instance, so its sign-in and header check carry over", () => {
    const client = sheetsClient(CONFIG);
    expect(sheetsClient({ ...CONFIG })).toBe(client);
  });

  it("makes a new client when the settings change", () => {
    const client = sheetsClient(CONFIG);
    expect(sheetsClient({ ...CONFIG, tab: "Returns 2027" })).not.toBe(client);
  });
});
