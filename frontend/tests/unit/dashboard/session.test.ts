// @vitest-environment node
import { describe, expect, it } from "vitest";
import { demoCookieOptions, sessionSecret, signSandboxId, verifySandboxCookie } from "@/features/dashboard/session";

const ID = "3f9a7c2e-8b41-4d6a-9e35-1c27b8f04d92";
const SECRET = "test-secret";

describe("the demo cookie", () => {
  it("gives back the copy id it was signed with", () => {
    expect(verifySandboxCookie(signSandboxId(ID, SECRET), SECRET)).toBe(ID);
  });

  it("rejects a cookie that was changed, cut short or made up", () => {
    const value = signSandboxId(ID, SECRET);
    const signature = value.split(".")[1];
    expect(signature.endsWith("AA")).toBe(false); // so the second case below really changes the signature
    for (const bad of [
      value.replace(ID.slice(0, 4), "ffff"), // someone else's copy id
      `${value.slice(0, -2)}AA`,
      undefined,
      "",
      ".",
      "abc",
      `${ID}.`,
      `not-a-uuid.${signature}`,
    ]) {
      expect(verifySandboxCookie(bad, SECRET)).toBeNull();
    }
  });

  it("rejects a cookie signed with another secret", () => {
    expect(verifySandboxCookie(signSandboxId(ID, SECRET), "other-secret")).toBeNull();
  });

  it("is http-only, scoped to the dashboard, lasts a day, and is secure outside local development", () => {
    expect(demoCookieOptions("production")).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/dashboard",
      maxAge: 86400,
    });
    expect(demoCookieOptions("preview").secure).toBe(true);
    expect(demoCookieOptions("development").secure).toBe(false);
  });

  it("refuses to run without a session secret", () => {
    expect(() => sessionSecret({})).toThrow("SESSION_SECRET is not set");
    expect(() => sessionSecret({ SESSION_SECRET: "" })).toThrow("SESSION_SECRET is not set");
    expect(sessionSecret({ SESSION_SECRET: "s3cret" })).toBe("s3cret");
  });
});
