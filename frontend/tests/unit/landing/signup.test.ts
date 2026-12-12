// @vitest-environment node
import { describe, expect, it } from "vitest";
import { emailKey } from "@/features/landing/email-key";
import { checkField, checkSignup, maskEmail } from "@/features/landing/signup";

const COMPLETE = { firstName: "Maya", email: "maya@example.com", jar: "wide", bakes: "weekly", note: "" };

describe("checkSignup", () => {
  it("accepts a complete sign-up and tidies it", () => {
    expect(
      checkSignup({ firstName: "  Maya ", email: " Maya@Example.com ", jar: "wide", bakes: "weekly", note: "  " }),
    ).toEqual({
      ok: true,
      data: { firstName: "Maya", email: "Maya@Example.com", jar: "wide", bakes: "weekly", note: null },
    });
  });

  it("names every missing field", () => {
    expect(checkSignup({})).toEqual({
      ok: false,
      errors: {
        firstName: "Enter your first name.",
        email: "Enter your email address.",
        jar: "Choose your jar.",
        bakes: "Choose how often you bake.",
      },
    });
  });

  it.each([
    ["firstName", "M".repeat(61), "Keep your first name to 60 characters or fewer."],
    ["email", "maya@", "Enter an email address like name@example.com."],
    ["email", `${"m".repeat(243)}@example.com`, "Keep the email address to 254 characters or fewer."],
    ["jar", "jam", "Choose your jar."],
    ["bakes", "daily", "Choose how often you bake."],
    ["note", "n".repeat(301), "Keep the note to 300 characters or fewer."],
  ])("explains a bad %s", (field, value, message) => {
    expect(checkSignup({ ...COMPLETE, [field]: value })).toEqual({ ok: false, errors: { [field]: message } });
  });

  it("accepts the longest name and note", () => {
    const result = checkSignup({ ...COMPLETE, firstName: "M".repeat(60), note: "n".repeat(300) });
    expect(result.ok).toBe(true);
  });
});

describe("checkField", () => {
  it("checks one field at a time", () => {
    expect(checkField("email", "maya@")).toBe("Enter an email address like name@example.com.");
    expect(checkField("email", "maya@example.com")).toBeNull();
    expect(checkField("note", "")).toBeNull();
    expect(checkField("jar", "")).toBe("Choose your jar.");
  });
});

describe("maskEmail", () => {
  it("masks an email to its first letter and domain", () => {
    expect(maskEmail("maya@example.com")).toBe("m•••@example.com");
    expect(maskEmail("M@x.io")).toBe("M•••@x.io");
  });
});

describe("emailKey", () => {
  it("is one keyed hash per address, however it's typed", () => {
    const key = emailKey(" Maya@Example.com ", "s");
    expect(key).toBe(emailKey("maya@example.com", "s"));
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(emailKey("maya@example.com", "t")).not.toBe(key);
  });
});
