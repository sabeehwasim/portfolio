// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isUuid, sessionSecret, signSandboxId, verifySandboxCookie } from "@/lib/signed-id";
import { newSandboxId } from "@/lib/uuid7";

const ID = "3f9a7c2e-8b41-4d6a-9e35-1c27b8f04d92";
const SECRET = "test-secret";

describe("a signed copy id", () => {
  it("accepts only the exact cookie it signed", () => {
    const value = signSandboxId(ID, SECRET);
    expect(verifySandboxCookie(value, SECRET)).toBe(ID);
    expect(verifySandboxCookie(`${value.slice(0, -1)}${value.endsWith("A") ? "B" : "A"}`, SECRET)).toBeNull();
    expect(verifySandboxCookie(value.replace(".", ""), SECRET)).toBeNull();
    expect(verifySandboxCookie(`not-a-uuid.${value.split(".")[1]}`, SECRET)).toBeNull();
    expect(verifySandboxCookie(value, "other-secret")).toBeNull();
  });

  it("knows a uuid when it sees one", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid(`${ID}0`)).toBe(false);
  });

  it("refuses to run without a session secret", () => {
    expect(() => sessionSecret({})).toThrow("SESSION_SECRET is not set");
    expect(sessionSecret({ SESSION_SECRET: "s3cret" })).toBe("s3cret");
  });

  it("makes time-ordered version 7 ids", () => {
    const ids = [newSandboxId(), newSandboxId(), newSandboxId()];
    expect(ids).toEqual([...ids].sort());
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
